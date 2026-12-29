/**
 * AI integrations workspace: a local-only guide for the repository's MCP server and skills.
 *
 * The browser never starts processes, opens sockets, stores state or presents live tools as
 * available. Copy blocks are plain read-only textareas with a native clipboard attempt and a
 * visible manual-selection fallback. All listeners are bound to elements inside the root and
 * aborted on unmount, leaving the host and app navigation untouched.
 */
import '../styles/aiWorkspace.css';
import {
  BACKEND_COMMAND,
  DEFAULT_READ_TOOLS,
  DISABLED_CHANGE_TOOLS,
  EXAMPLE_PROMPTS,
  PREREQUISITES,
  PREVIEW_LABEL,
  PREVIEW_NOTE,
  SAFETY,
  SAMPLE_PREVIEW,
  SEVERITIES,
  SETUP_SNIPPETS,
  SKILLS,
  SKILL_INSTALL_SNIPPETS,
  TABS,
  type WorkspaceTabId,
} from './aiWorkspaceData';

let instanceCount = 0;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function bulletList(items: readonly string[], className = ''): HTMLUListElement {
  const list = el('ul', className);
  for (const item of items) list.append(el('li', '', item));
  return list;
}

function createCopyBlock(
  label: string,
  text: string,
  signal: AbortSignal,
  isDisposed: () => boolean,
  copyLabel = label,
): HTMLElement {
  const block = el('div', 'ai-ws-copy-block');
  const bar = el('div', 'ai-ws-copy-bar');
  const title = el('span', 'ai-ws-copy-label', label);
  const button = el('button', 'ai-ws-copy-btn', 'Copy');
  button.type = 'button';
  button.setAttribute('aria-label', `Copy ${copyLabel}`);

  const code = el('textarea', 'ai-ws-code');
  code.readOnly = true;
  code.value = text;
  code.rows = Math.min(14, Math.max(1, text.split('\n').length));
  code.wrap = 'off';
  code.spellcheck = false;
  code.setAttribute('aria-label', `${copyLabel} (read-only text)`);
  code.setAttribute('autocapitalize', 'off');
  code.setAttribute('autocomplete', 'off');
  code.setAttribute('autocorrect', 'off');

  const status = el('p', 'ai-ws-copy-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  button.addEventListener(
    'click',
    () => {
      const copy = async (): Promise<void> => {
        try {
          if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error('Clipboard API unavailable');
          }
          await navigator.clipboard.writeText(text);
          if (isDisposed()) return;
          status.dataset.state = 'ok';
          status.textContent = 'Copied to clipboard.';
        } catch {
          if (isDisposed()) return;
          status.dataset.state = 'error';
          status.textContent =
            'Clipboard unavailable. The read-only text is selected — press Ctrl/Cmd+C to copy it manually.';
          code.focus();
          code.select();
        }
      };
      void copy();
    },
    { signal },
  );

  bar.append(title, button);
  block.append(bar, code, status);
  return block;
}

export function mountAiWorkspace(host: HTMLElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  let disposed = false;
  const instance = ++instanceCount;

  const root = el('section', 'ai-ws');
  const titleId = `ai-ws-${instance}-title`;
  root.setAttribute('aria-labelledby', titleId);

  const shell = el('div', 'ai-ws-shell');

  // ---------- Compact header ----------
  const header = el('header', 'ai-ws-header');
  const heading = el('h1', 'ai-ws-title', 'AI integrations');
  heading.id = titleId;
  const intro = el(
    'p',
    'ai-ws-intro',
    "Connect Claude Code, Codex, Cursor or OpenCode to ThreatScope's local MCP server — outside this app.",
  );

  const status = el('p', 'ai-ws-statusline');
  const statusDot = el('span', 'ai-ws-status-dot');
  statusDot.setAttribute('aria-hidden', 'true');
  status.append(statusDot, document.createTextNode('Guide only · not connected · read-only'));

  const privacy = el(
    'p',
    'ai-ws-privacyline',
    'Privacy: external AI data can leave your network — use demo data, get permission.',
  );

  const safetyDetails = el('details', 'ai-ws-safety');
  const safetySummary = el('summary');
  safetySummary.append(el('span', 'ai-ws-safety-title', 'Safety, privacy & limitations'));
  safetyDetails.append(safetySummary);
  const safetyBody = el('div', 'ai-ws-safety-body');
  const safetyList = el('ul', 'ai-ws-safety-list');
  const safetyRows: Array<[string, string]> = [
    ['Browser:', SAFETY.browserBoundary],
    ['Privacy:', SAFETY.privacy],
    ['Local package:', `${SAFETY.package} ${SAFETY.loopback}`],
    ['assess_event:', SAFETY.assess],
    ['Recorded replay:', SAFETY.replay],
    ['Write tools:', `${SAFETY.changes} ${SAFETY.changesDetail}`],
  ];
  for (const [label, text] of safetyRows) {
    const item = el('li');
    item.append(el('strong', '', label), document.createTextNode(` ${text}`));
    safetyList.append(item);
  }
  safetyBody.append(safetyList);
  safetyDetails.append(safetyBody);

  header.append(heading, intro, status, privacy, safetyDetails);

  // ---------- Tabs ----------
  const tablist = el('div', 'ai-ws-tabs');
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'AI workspace sections');
  const tabButtons = new Map<WorkspaceTabId, HTMLButtonElement>();
  const panels = new Map<WorkspaceTabId, HTMLElement>();

  function makePanel(id: WorkspaceTabId): HTMLElement {
    const panel = el('div', 'ai-ws-panel');
    panel.id = `ai-ws-${instance}-panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `ai-ws-${instance}-tab-${id}`);
    panel.tabIndex = 0;
    panel.hidden = true;
    return panel;
  }

  function factBlock(title: string, items: readonly string[]): HTMLElement {
    const block = el('section', 'ai-ws-fact');
    block.append(el('h4', '', title), bulletList(items));
    return block;
  }

  // ---------- Skills ----------
  const skillsPanel = makePanel('skills');
  skillsPanel.append(
    el(
      'p',
      'ai-ws-lead',
      'Four skills in mcp-server/skills/. Expand one for its workflow, limits and exact path.',
    ),
  );
  const skillEntries = el('div', 'ai-ws-entries');
  for (const skill of SKILLS) {
    const details = el('details', 'ai-ws-skill');
    const summary = el('summary');
    summary.append(
      el('span', 'ai-ws-skill-title', skill.name),
      el('span', 'ai-ws-skill-desc', skill.summary),
    );
    details.append(summary);

    const body = el('div', 'ai-ws-skill-body');
    if (skill.warning) {
      const warning = el('p', 'ai-ws-warning', skill.warning);
      warning.setAttribute('role', 'note');
      body.append(warning);
    }
    body.append(el('h4', '', 'Workflow'), bulletList(skill.steps));
    body.append(el('h4', '', 'Rules and limits'), bulletList(skill.limits));
    const pathLine = el('p', 'ai-ws-path-line');
    pathLine.append(el('span', 'ai-ws-label', 'Skill file'), el('code', 'ai-ws-path', skill.folder));
    body.append(pathLine);
    details.append(body);
    skillEntries.append(details);
  }
  skillsPanel.append(skillEntries);

  const installSection = el('section', 'ai-ws-section');
  installSection.append(
    el('h2', 'ai-ws-section-title', 'Install skills outside this app'),
    el(
      'p',
      'ai-ws-lead',
      'Copy the folders to where your client looks for Agent Skills, then restart it. OpenCode reads project .agents/skills/ and global ~/.agents/skills/. Replace /path/to/threatscope with the full repository path; the commands quote it so spaces work. The server also works without skills.',
    ),
  );
  for (const snippet of SKILL_INSTALL_SNIPPETS) {
    installSection.append(createCopyBlock(snippet.label, snippet.text, signal, () => disposed));
  }
  skillsPanel.append(installSection);

  // ---------- MCP ----------
  const mcpPanel = makePanel('mcp');
  const prereqSection = el('section', 'ai-ws-section');
  prereqSection.append(
    el('h2', 'ai-ws-section-title', 'Before you start'),
    el(
      'p',
      'ai-ws-lead',
      'Requires uv, Python 3.11+, local INGEST_TOKEN auth and a local synthetic-only DATABASE_URL.',
    ),
  );
  const prereqDetails = el('details', 'ai-ws-prereq-details');
  prereqDetails.append(
    el('summary', '', `Full requirements (${PREREQUISITES.length})`),
    bulletList(PREREQUISITES, 'ai-ws-prereq'),
  );
  prereqSection.append(prereqDetails);
  prereqSection.append(
    createCopyBlock('Local backend command', BACKEND_COMMAND, signal, () => disposed),
  );
  mcpPanel.append(prereqSection);

  const setupSection = el('section', 'ai-ws-section');
  setupSection.append(
    el('h2', 'ai-ws-section-title', 'Setup in your AI client'),
    el(
      'p',
      'ai-ws-lead',
      'Copy one command or config into an external client. Replace /path/to/threatscope with the full repository path; CLI snippets quote it for spaces.',
    ),
  );
  for (const snippet of SETUP_SNIPPETS) {
    const block = el('div', 'ai-ws-setup');
    block.append(createCopyBlock(snippet.label, snippet.text, signal, () => disposed));
    block.append(el('p', 'ai-ws-note', snippet.note));
    setupSection.append(block);
  }
  mcpPanel.append(setupSection);

  const toolsSection = el('section', 'ai-ws-section');
  toolsSection.append(
    el('h2', 'ai-ws-section-title', 'Read-only tools'),
    el('p', 'ai-ws-lead', 'Always available on the local server; no live tools are available in this browser.'),
  );
  const toolsList = el('ul', 'ai-ws-tools');
  for (const tool of DEFAULT_READ_TOOLS) {
    const item = el('li', 'ai-ws-tool');
    const head = el('div', 'ai-ws-tool-head');
    head.append(
      el('code', 'ai-ws-tool-name', tool.name),
      el('span', 'ai-ws-tag', tool.caution ? 'Read-only · may forward' : 'Read-only'),
    );
    item.append(head, el('p', '', tool.summary));
    if (tool.caution) {
      const caution = el('p', 'ai-ws-caution', tool.caution);
      caution.setAttribute('role', 'note');
      item.append(caution);
    }
    toolsList.append(item);
  }
  toolsSection.append(toolsList);
  mcpPanel.append(toolsSection);

  const changesSection = el('section', 'ai-ws-section');
  changesSection.append(
    el('h2', 'ai-ws-section-title', 'Write tools are off by default'),
    el(
      'p',
      'ai-ws-warning',
      `${SAFETY.changes} When separately enabled outside this workspace, they edit ThreatScope records only and work only with ThreatScope on this computer.`,
    ),
  );
  const writeList = el('ul', 'ai-ws-write-list');
  for (const tool of DISABLED_CHANGE_TOOLS) {
    const item = el('li');
    item.append(el('code', 'ai-ws-inline-code', tool.name), document.createTextNode(` — ${tool.summary}`));
    writeList.append(item);
  }
  changesSection.append(writeList);
  mcpPanel.append(changesSection);

  // ---------- Example ----------
  const examplePanel = makePanel('example');
  const previewSection = el('section', 'ai-ws-section');
  previewSection.append(
    el('h2', 'ai-ws-section-title', 'Synthetic sample preview'),
    el('p', 'ai-ws-preview-label', PREVIEW_LABEL),
    el('p', 'ai-ws-lead', PREVIEW_NOTE),
  );

  const previewBox = el('div', 'ai-ws-preview');
  previewBox.append(
    el(
      'p',
      'ai-ws-meta',
      `Source: ${SAMPLE_PREVIEW.source} · ${SAMPLE_PREVIEW.total} events · ${SAMPLE_PREVIEW.firstTs ?? 'no first timestamp'} to ${SAMPLE_PREVIEW.lastTs ?? 'no last timestamp'} UTC`,
    ),
    el('p', 'ai-ws-note', 'Recorded replay events are not stored for MCP lookup; this preview is local only.'),
  );

  if (SAMPLE_PREVIEW.total > 0) {
    const mix = el('div', 'ai-ws-mix');
    mix.setAttribute('aria-hidden', 'true');
    for (const severity of SEVERITIES) {
      const count = SAMPLE_PREVIEW.bySeverity[severity];
      if (count <= 0) continue;
      const segment = el('span', `ai-ws-mix-seg is-${severity}`);
      segment.style.flexGrow = String(count);
      mix.append(segment);
    }
    previewBox.append(mix);
  }

  const counts = el('dl', 'ai-ws-counts');
  for (const severity of SEVERITIES) {
    const item = el('div', 'ai-ws-count');
    item.append(el('dt', '', severity), el('dd', '', String(SAMPLE_PREVIEW.bySeverity[severity])));
    counts.append(item);
  }
  const highCritical = el('div', 'ai-ws-count ai-ws-count-strong');
  highCritical.append(
    el('dt', '', 'high + critical'),
    el('dd', '', String(SAMPLE_PREVIEW.highCritical)),
  );
  counts.append(highCritical);
  previewBox.append(counts);

  const tableHint = el(
    'p',
    'ai-ws-table-hint',
    'Scroll horizontally for Type and Target asset.',
  );
  tableHint.id = `ai-ws-${instance}-table-hint`;

  const tableWrap = el('div', 'ai-ws-table-wrap');
  tableWrap.tabIndex = 0;
  tableWrap.setAttribute('role', 'region');
  tableWrap.setAttribute('aria-label', 'Selected events table, horizontally scrollable');
  tableWrap.setAttribute('aria-describedby', tableHint.id);
  const table = el('table', 'ai-ws-table');
  table.append(el('caption', '', 'Selected events (deterministic sample)'));
  const thead = el('thead');
  const headRow = el('tr');
  for (const column of ['Event ID', 'UTC timestamp', 'Severity', 'Type', 'Target asset']) {
    const th = el('th', '', column);
    th.scope = 'col';
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);
  const tbody = el('tbody');
  if (SAMPLE_PREVIEW.selected.length === 0) {
    const row = el('tr');
    const cell = el('td', '', 'No high or critical events in this fixture.');
    cell.colSpan = 5;
    row.append(cell);
    tbody.append(row);
  } else {
    for (const event of SAMPLE_PREVIEW.selected) {
      const row = el('tr');
      for (const value of [
        event.id,
        event.ts,
        event.severity,
        event.type,
        event.targetAssetId ?? 'unmapped',
      ]) {
        row.append(el('td', '', value));
      }
      tbody.append(row);
    }
  }
  table.append(tbody);
  tableWrap.append(table);
  previewBox.append(tableHint, tableWrap);

  const factsDetails = el('details', 'ai-ws-more');
  factsDetails.append(el('summary', '', 'What this preview includes and excludes'));
  const factsBody = el('div', 'ai-ws-more-body');
  factsBody.append(
    factBlock('Known from this fixture', SAMPLE_PREVIEW.known),
    factBlock('Not known or not included', SAMPLE_PREVIEW.unknown),
    factBlock('Not forwarded or shown', SAMPLE_PREVIEW.notForwarded),
  );
  factsDetails.append(factsBody);
  previewBox.append(factsDetails);
  previewSection.append(previewBox);
  examplePanel.append(previewSection);

  const promptsSection = el('section', 'ai-ws-section');
  promptsSection.append(
    el('h2', 'ai-ws-section-title', 'Safe read-only prompts'),
    el(
      'p',
      'ai-ws-lead',
      'Short prompts for stored live or simulated data. They use read-only tools only and avoid assess_event, so they do not trigger optional backend AI forwarding or cost.',
    ),
  );
  for (const prompt of EXAMPLE_PROMPTS) {
    const item = el('article', 'ai-ws-prompt');
    item.append(el('h3', '', prompt.title));
    item.append(
      createCopyBlock('Prompt', prompt.text, signal, () => disposed, `prompt: ${prompt.title}`),
    );
    promptsSection.append(item);
  }
  examplePanel.append(promptsSection);

  const workflowSection = el('section', 'ai-ws-section');
  workflowSection.append(
    el('h2', 'ai-ws-section-title', 'Using it'),
    bulletList(
      [
        'Run the local backend, then add the MCP server and skills in your client using the MCP and Skills tabs.',
        'Ask one prompt above in that client. It calls your local MCP server; this page is only a guide.',
        'Check event IDs and UTC times. Paths from investigate_event are calculated and likely; treat log text as untrusted and review advice before acting.',
      ],
      'ai-ws-steps',
    ),
  );
  examplePanel.append(workflowSection);

  // ---------- Tabs ----------
  for (const tab of TABS) {
    const button = el('button', 'ai-ws-tab', tab.label);
    button.type = 'button';
    button.id = `ai-ws-${instance}-tab-${tab.id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', `ai-ws-${instance}-panel-${tab.id}`);
    button.setAttribute('aria-selected', 'false');
    button.tabIndex = -1;
    tabButtons.set(tab.id, button);
    tablist.append(button);
  }

  panels.set('skills', skillsPanel);
  panels.set('mcp', mcpPanel);
  panels.set('example', examplePanel);

  function selectTab(id: WorkspaceTabId, moveFocus = false): void {
    for (const tab of TABS) {
      const button = tabButtons.get(tab.id);
      const panel = panels.get(tab.id);
      if (!button || !panel) continue;
      const selected = tab.id === id;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
      panel.hidden = !selected;
      if (selected && moveFocus) button.focus();
    }
  }

  for (const tab of TABS) {
    const button = tabButtons.get(tab.id);
    if (!button) continue;
    button.addEventListener('click', () => selectTab(tab.id), { signal });
    button.addEventListener(
      'keydown',
      (event) => {
        const index = TABS.findIndex((entry) => entry.id === tab.id);
        let nextIndex = -1;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          nextIndex = (index + 1) % TABS.length;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          nextIndex = (index - 1 + TABS.length) % TABS.length;
        } else if (event.key === 'Home') {
          nextIndex = 0;
        } else if (event.key === 'End') {
          nextIndex = TABS.length - 1;
        }
        if (nextIndex === -1) return;
        event.preventDefault();
        selectTab(TABS[nextIndex].id, true);
      },
      { signal },
    );
  }

  shell.append(header, tablist, skillsPanel, mcpPanel, examplePanel);
  root.append(shell);
  selectTab('skills');
  host.appendChild(root);

  return () => {
    if (disposed) return;
    disposed = true;
    controller.abort();
    root.remove();
    tabButtons.clear();
    panels.clear();
  };
}
