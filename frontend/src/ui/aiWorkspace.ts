/**
 * AI integrations workspace: a local-only guide for the repository's MCP server and skills.
 *
 * The browser never starts processes, opens sockets, stores state or presents live tools as
 * available. Copy blocks are plain read-only textareas with a native clipboard attempt and a
 * visible manual-selection fallback. All listeners are bound to elements inside the root and
 * aborted on unmount, leaving the host and app navigation untouched.
 *
 * Copy is localized through the shared i18n shell keys plus the typed local AI dictionary.
 * Locale changes repaint existing nodes in place so open disclosures, the selected tab, focus,
 * textarea selection and clipboard feedback survive a language switch.
 */
import '../styles/aiWorkspace.css';
import { formatNumber, getLocale, subscribeLocale, t, type MessageKey } from '../i18n';
import type { Severity } from '../types/contract';
import { aiT } from './aiUiMessages';
import { icon } from './icons';
import {
  BACKEND_COMMAND,
  DEFAULT_READ_TOOLS,
  DISABLED_CHANGE_TOOLS,
  EXAMPLE_PROMPTS,
  PREREQUISITES,
  PREVIEW_COLUMN_KEYS,
  SAMPLE_PREVIEW,
  SEVERITIES,
  SETUP_SNIPPETS,
  SKILLS,
  SKILL_INSTALL_SNIPPETS,
  TABS,
  WORKFLOW_STEP_KEYS,
  presentChangeTool,
  presentInstallSnippet,
  presentPreviewFacts,
  presentPrerequisites,
  presentPrompt,
  presentSafety,
  presentSetupSnippet,
  presentSkill,
  presentTool,
  toolTag,
  type WorkspaceTabId,
} from './aiWorkspaceData';

let instanceCount = 0;

type Updater = () => void;

const SEVERITY_LABEL_KEYS: Record<Severity, MessageKey> = {
  info: 'severity.info',
  low: 'severity.low',
  medium: 'severity.medium',
  high: 'severity.high',
  critical: 'severity.critical',
};

function severityLabel(severity: Severity): string {
  return t(SEVERITY_LABEL_KEYS[severity]);
}

function tabLabel(tabId: WorkspaceTabId): string {
  if (tabId === 'skills') return aiT('tabs.skills');
  return t(tabId === 'mcp' ? 'ai.tabMcp' : 'ai.tabExample');
}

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

function liveText(node: Node, getText: () => string, updaters: Updater[]): void {
  const apply = (): void => {
    node.textContent = getText();
  };
  apply();
  updaters.push(apply);
}

function liveEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  getText: () => string,
  updaters: Updater[],
): HTMLElementTagNameMap[K] {
  const node = el(tag, className);
  liveText(node, getText, updaters);
  return node;
}

function liveAttr(node: Element, name: string, getValue: () => string, updaters: Updater[]): void {
  const apply = (): void => {
    node.setAttribute(name, getValue());
  };
  apply();
  updaters.push(apply);
}

function liveList(
  list: HTMLElement,
  getItems: () => readonly string[],
  updaters: Updater[],
): void {
  const apply = (): void => {
    const items = getItems();
    while (list.children.length > items.length) list.lastElementChild?.remove();
    while (list.children.length < items.length) list.append(el('li'));
    items.forEach((item, index) => {
      list.children[index].textContent = item;
    });
  };
  apply();
  updaters.push(apply);
}

function livePairRow(
  getLabel: () => string,
  getText: () => string,
  updaters: Updater[],
): HTMLLIElement {
  const item = el('li');
  const label = el('strong');
  liveText(label, getLabel, updaters);
  const value = document.createTextNode('');
  liveText(value, () => ` ${getText()}`, updaters);
  item.append(label, value);
  return item;
}

interface CopyBlockOptions {
  label: () => string;
  copyLabel?: () => string;
  text: () => string;
}

function createCopyBlock(
  options: CopyBlockOptions,
  signal: AbortSignal,
  isDisposed: () => boolean,
  updaters: Updater[],
): HTMLElement {
  const { label, text } = options;
  const copyLabel = options.copyLabel ?? label;

  const block = el('div', 'ai-ws-copy-block');
  const bar = el('div', 'ai-ws-copy-bar');
  const title = liveEl('span', 'ai-ws-copy-label', label, updaters);
  const button = liveEl('button', 'ai-ws-copy-btn', () => t('ai.copy'), updaters);
  button.type = 'button';
  liveAttr(button, 'aria-label', () => aiT('copy.aria', { label: copyLabel() }), updaters);

  const code = el('textarea', 'ai-ws-code');
  code.readOnly = true;
  const initialText = text();
  code.value = initialText;
  code.rows = Math.min(14, Math.max(1, initialText.split('\n').length));
  code.wrap = 'soft';
  code.spellcheck = false;
  liveAttr(code, 'aria-label', () => aiT('copy.codeAria', { label: copyLabel() }), updaters);
  code.setAttribute('autocapitalize', 'off');
  code.setAttribute('autocomplete', 'off');
  code.setAttribute('autocorrect', 'off');

  const fitCode = (): void => {
    if (code.clientWidth <= 0) return;
    code.style.height = 'auto';
    code.style.height = `${code.scrollHeight}px`;
  };

  updaters.push(() => {
    const next = text();
    if (code.value === next) return;
    const active = typeof document !== 'undefined' && document.activeElement === code;
    const selectionStart = active && typeof code.selectionStart === 'number' ? code.selectionStart : null;
    const selectionEnd = active && typeof code.selectionEnd === 'number' ? code.selectionEnd : null;
    code.value = next;
    code.rows = Math.min(14, Math.max(1, next.split('\n').length));
    fitCode();
    if (
      active &&
      selectionStart !== null &&
      selectionEnd !== null &&
      typeof code.setSelectionRange === 'function'
    ) {
      try {
        code.setSelectionRange(selectionStart, selectionEnd);
      } catch {
        /* detached or unsupported selection target */
      }
    }
  });

  // Width changes (mount, media queries, locale repaint) refit the block without looping:
  // setting the textarea height changes the block height, so ignore same-width callbacks.
  let observedWidth = -1;
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      const width = code.clientWidth;
      if (width <= 0 || width === observedWidth) return;
      observedWidth = width;
      fitCode();
    });
    observer.observe(block);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }

  const status = el('p', 'ai-ws-copy-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const refreshStatus = (): void => {
    const state = status.dataset.state;
    if (state === 'ok') status.textContent = t('ai.copied');
    else if (state === 'error') status.textContent = t('ai.copyUnavailable');
    else status.textContent = '';
  };
  updaters.push(refreshStatus);

  button.addEventListener(
    'click',
    () => {
      const copy = async (): Promise<void> => {
        const text = options.text();
        try {
          if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error('Clipboard API unavailable');
          }
          await navigator.clipboard.writeText(text);
          if (isDisposed()) return;
          status.dataset.state = 'ok';
          refreshStatus();
        } catch {
          if (isDisposed()) return;
          status.dataset.state = 'error';
          refreshStatus();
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
  const updaters: Updater[] = [];

  const root = el('section', 'ai-ws');
  root.dataset.locale = getLocale();
  updaters.push(() => {
    root.dataset.locale = getLocale();
  });
  const titleId = `ai-ws-${instance}-title`;
  root.setAttribute('aria-labelledby', titleId);

  const shell = el('div', 'ai-ws-shell');

  // ---------- Compact header ----------
  const header = el('header', 'ai-ws-header');
  const headTop = el('div', 'ai-ws-headrow');
  const heading = liveEl('h1', 'ai-ws-title', () => t('ai.title'), updaters);
  heading.id = titleId;
  const intro = liveEl('p', 'ai-ws-intro', () => aiT('header.subtitle'), updaters);

  const status = el('p', 'ai-ws-statusline');
  const statusDot = el('span', 'ai-ws-status-dot');
  statusDot.setAttribute('aria-hidden', 'true');
  const statusText = document.createTextNode('');
  liveText(statusText, () => aiT('header.status'), updaters);
  status.append(statusDot, statusText);
  headTop.append(heading, status);

  const privacy = el('p', 'ai-ws-privacyline');
  const privacyIcon = el('span', 'ai-ws-privacy-icon');
  privacyIcon.setAttribute('aria-hidden', 'true');
  privacyIcon.append(document.createRange().createContextualFragment(icon('info', 14)));
  const privacyText = liveEl('span', 'ai-ws-privacy-text', () => aiT('header.privacy'), updaters);
  privacy.append(privacyIcon, privacyText);

  const safetyDetails = el('details', 'ai-ws-safety');
  const safetySummary = el('summary');
  safetySummary.append(liveEl('span', 'ai-ws-safety-title', () => t('ai.safetyTitle'), updaters));
  safetyDetails.append(safetySummary);
  const safetyBody = el('div', 'ai-ws-safety-body');
  const safetyList = el('ul', 'ai-ws-safety-list');
  const getSafety = () => presentSafety(aiT);
  const safetyRows: Array<[() => string, () => string]> = [
    [() => t('ai.safetyBrowser'), () => getSafety().browserBoundary],
    [() => t('ai.safetyPrivacy'), () => getSafety().privacy],
    [() => t('ai.safetyLocal'), () => `${getSafety().package} ${getSafety().loopback}`],
    [() => 'assess_event:', () => getSafety().assess],
    [() => t('ai.safetyRecordedReplay'), () => getSafety().replay],
    [() => t('ai.safetyWriteTools'), () => `${getSafety().changes} ${getSafety().changesDetail}`],
  ];
  for (const [getLabel, getText] of safetyRows) {
    safetyList.append(livePairRow(getLabel, getText, updaters));
  }
  safetyBody.append(safetyList);
  safetyDetails.append(safetyBody);

  header.append(headTop, intro, privacy, safetyDetails);

  // ---------- Tabs ----------
  const tablist = el('div', 'ai-ws-tabs');
  tablist.setAttribute('role', 'tablist');
  liveAttr(tablist, 'aria-label', () => t('ai.tabsLabel'), updaters);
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

  function factBlock(getTitle: () => string, getItems: () => readonly string[]): HTMLElement {
    const block = el('section', 'ai-ws-fact');
    const list = el('ul');
    liveList(list, getItems, updaters);
    block.append(liveEl('h4', '', getTitle, updaters), list);
    return block;
  }

  // ---------- Skills ----------
  const skillsPanel = makePanel('skills');
  skillsPanel.append(liveEl('p', 'ai-ws-lead', () => aiT('skills.lead'), updaters));
  const skillEntries = el('div', 'ai-ws-entries');
  for (const skill of SKILLS) {
    const details = el('details', 'ai-ws-skill');
    const summary = el('summary');
    summary.append(el('span', 'ai-ws-skill-title', skill.name));
    if (skill.warning) {
      summary.append(liveEl('span', 'ai-ws-skill-flag', () => aiT('skills.writeOff'), updaters));
    }
    details.append(summary);

    const body = el('div', 'ai-ws-skill-body');
    body.append(
      liveEl('p', 'ai-ws-skill-desc', () => presentSkill(skill, aiT).summary, updaters),
    );
    if (skill.warning) {
      const warning = liveEl(
        'p',
        'ai-ws-warning',
        () => presentSkill(skill, aiT).warning ?? '',
        updaters,
      );
      warning.setAttribute('role', 'note');
      body.append(warning);
    }
    body.append(liveEl('h4', '', () => aiT('skills.workflow'), updaters));
    const steps = el('ul');
    liveList(steps, () => presentSkill(skill, aiT).steps, updaters);
    body.append(steps);
    body.append(liveEl('h4', '', () => aiT('skills.rules'), updaters));
    const limits = el('ul');
    liveList(limits, () => presentSkill(skill, aiT).limits, updaters);
    body.append(limits);
    const pathLine = el('p', 'ai-ws-path-line');
    pathLine.append(
      liveEl('span', 'ai-ws-label', () => aiT('skills.file'), updaters),
      el('code', 'ai-ws-path', skill.folder),
    );
    body.append(pathLine);
    details.append(body);
    skillEntries.append(details);
  }
  skillsPanel.append(skillEntries);

  const installSection = el('section', 'ai-ws-section');
  installSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('skills.install.title'), updaters),
    liveEl('p', 'ai-ws-lead', () => aiT('skills.install.lead'), updaters),
  );
  for (const snippet of SKILL_INSTALL_SNIPPETS) {
    installSection.append(
      createCopyBlock(
        {
          label: () => presentInstallSnippet(snippet, aiT).label,
          text: () => snippet.text,
        },
        signal,
        () => disposed,
        updaters,
      ),
    );
  }
  skillsPanel.append(installSection);

  // ---------- MCP ----------
  const mcpPanel = makePanel('mcp');
  const prereqSection = el('section', 'ai-ws-section');
  prereqSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('mcp.prereq.title'), updaters),
    liveEl('p', 'ai-ws-lead', () => aiT('mcp.prereq.summary'), updaters),
  );
  const prereqDetails = el('details', 'ai-ws-prereq-details');
  prereqDetails.append(
    liveEl(
      'summary',
      '',
      () => aiT('mcp.prereq.details', { count: PREREQUISITES.length }),
      updaters,
    ),
  );
  const prereqList = el('ul', 'ai-ws-prereq');
  liveList(prereqList, () => presentPrerequisites(aiT), updaters);
  prereqDetails.append(prereqList);
  prereqSection.append(prereqDetails);
  prereqSection.append(
    createCopyBlock(
      {
        label: () => aiT('mcp.backend.label'),
        text: () => BACKEND_COMMAND,
      },
      signal,
      () => disposed,
      updaters,
    ),
  );
  mcpPanel.append(prereqSection);

  const setupSection = el('section', 'ai-ws-section');
  setupSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('mcp.setup.title'), updaters),
    liveEl('p', 'ai-ws-lead', () => aiT('mcp.setup.lead'), updaters),
  );
  const setupNotes = el('ul', 'ai-ws-note-list');
  for (const snippet of SETUP_SNIPPETS) {
    const block = el('div', 'ai-ws-setup');
    block.append(
      createCopyBlock(
        {
          label: () => presentSetupSnippet(snippet, aiT).label,
          text: () => snippet.text,
        },
        signal,
        () => disposed,
        updaters,
      ),
    );
    setupSection.append(block);
    const noteItem = el('li');
    noteItem.append(liveEl('strong', '', () => presentSetupSnippet(snippet, aiT).label, updaters));
    const noteText = document.createTextNode('');
    liveText(noteText, () => ` — ${presentSetupSnippet(snippet, aiT).note}`, updaters);
    noteItem.append(noteText);
    setupNotes.append(noteItem);
  }
  const notesDetails = el('details', 'ai-ws-more ai-ws-fold');
  notesDetails.append(
    liveEl('summary', '', () => aiT('mcp.setup.notes', { count: SETUP_SNIPPETS.length }), updaters),
    setupNotes,
  );
  setupSection.append(notesDetails);
  mcpPanel.append(setupSection);

  const toolsSection = el('section', 'ai-ws-section');
  toolsSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('mcp.tools.title'), updaters),
  );
  const toolsDetails = el('details', 'ai-ws-more ai-ws-fold');
  toolsDetails.append(
    liveEl('summary', '', () => aiT('mcp.tools.toggle', { count: DEFAULT_READ_TOOLS.length }), updaters),
  );
  const toolsBody = el('div', 'ai-ws-more-body');
  toolsBody.append(liveEl('p', 'ai-ws-lead', () => aiT('mcp.tools.lead'), updaters));
  const toolsList = el('ul', 'ai-ws-tools');
  for (const tool of DEFAULT_READ_TOOLS) {
    const item = el('li', 'ai-ws-tool');
    const head = el('div', 'ai-ws-tool-head');
    head.append(
      el('code', 'ai-ws-tool-name', tool.name),
      liveEl('span', 'ai-ws-tag', () => toolTag(tool, aiT), updaters),
    );
    item.append(
      head,
      liveEl('p', '', () => presentTool(tool, aiT).summary, updaters),
    );
    if (tool.caution) {
      const caution = liveEl(
        'p',
        'ai-ws-caution',
        () => presentTool(tool, aiT).caution ?? '',
        updaters,
      );
      caution.setAttribute('role', 'note');
      item.append(caution);
    }
    toolsList.append(item);
  }
  toolsBody.append(toolsList);
  toolsDetails.append(toolsBody);
  toolsSection.append(toolsDetails);
  mcpPanel.append(toolsSection);

  const changesSection = el('section', 'ai-ws-section');
  changesSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('mcp.changes.title'), updaters),
    liveEl('p', 'ai-ws-warning', () => aiT('mcp.changes.warning'), updaters),
  );
  const writeList = el('ul', 'ai-ws-write-list');
  for (const tool of DISABLED_CHANGE_TOOLS) {
    const item = el('li');
    const summaryText = document.createTextNode('');
    liveText(summaryText, () => ` — ${presentChangeTool(tool, aiT).summary}`, updaters);
    item.append(el('code', 'ai-ws-inline-code', tool.name), summaryText);
    writeList.append(item);
  }
  const changesDetails = el('details', 'ai-ws-more ai-ws-fold');
  changesDetails.append(
    liveEl('summary', '', () => aiT('mcp.changes.toggle', { count: DISABLED_CHANGE_TOOLS.length }), updaters),
  );
  const changesBody = el('div', 'ai-ws-more-body');
  changesBody.append(writeList);
  changesDetails.append(changesBody);
  changesSection.append(changesDetails);
  mcpPanel.append(changesSection);

  // ---------- Example ----------
  const examplePanel = makePanel('example');
  const previewSection = el('section', 'ai-ws-section');
  previewSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('example.title'), updaters),
    liveEl('p', 'ai-ws-preview-label', () => t('ai.previewLabel'), updaters),
  );

  const previewBox = el('div', 'ai-ws-preview');
  previewBox.append(
    liveEl(
      'p',
      'ai-ws-meta',
      () =>
        aiT('preview.meta', {
          source: SAMPLE_PREVIEW.source,
          total: SAMPLE_PREVIEW.total,
          first: SAMPLE_PREVIEW.firstTs ?? aiT('preview.noFirst'),
          last: SAMPLE_PREVIEW.lastTs ?? aiT('preview.noLast'),
        }),
      updaters,
    ),
    liveEl('p', 'ai-ws-note', () => aiT('preview.replayNote'), updaters),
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
    item.append(
      liveEl('dt', '', () => severityLabel(severity), updaters),
      liveEl('dd', '', () => formatNumber(SAMPLE_PREVIEW.bySeverity[severity]), updaters),
    );
    counts.append(item);
  }
  const highCritical = el('div', 'ai-ws-count ai-ws-count-strong');
  highCritical.append(
    liveEl('dt', '', () => aiT('preview.highCritical'), updaters),
    liveEl('dd', '', () => formatNumber(SAMPLE_PREVIEW.highCritical), updaters),
  );
  counts.append(highCritical);
  previewBox.append(counts);

  const tableHint = liveEl('p', 'ai-ws-table-hint', () => aiT('preview.tableHint'), updaters);
  tableHint.id = `ai-ws-${instance}-table-hint`;

  const tableWrap = el('div', 'ai-ws-table-wrap');
  tableWrap.tabIndex = 0;
  tableWrap.setAttribute('role', 'region');
  liveAttr(tableWrap, 'aria-label', () => aiT('preview.tableAria'), updaters);
  tableWrap.setAttribute('aria-describedby', tableHint.id);
  const table = el('table', 'ai-ws-table');
  table.append(liveEl('caption', '', () => aiT('preview.caption'), updaters));
  const thead = el('thead');
  const headRow = el('tr');
  for (const columnKey of PREVIEW_COLUMN_KEYS) {
    const th = liveEl('th', '', () => aiT(columnKey), updaters);
    th.scope = 'col';
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);
  const tbody = el('tbody');
  if (SAMPLE_PREVIEW.selected.length === 0) {
    const row = el('tr');
    const cell = liveEl('td', '', () => aiT('preview.empty'), updaters);
    cell.colSpan = 5;
    row.append(cell);
    tbody.append(row);
  } else {
    for (const event of SAMPLE_PREVIEW.selected) {
      const row = el('tr');
      row.append(
        el('td', '', event.id),
        el('td', '', event.ts),
        liveEl('td', '', () => severityLabel(event.severity), updaters),
        el('td', '', event.type),
        event.targetAssetId
          ? el('td', '', event.targetAssetId)
          : liveEl('td', '', () => aiT('preview.unmapped'), updaters),
      );
      tbody.append(row);
    }
  }
  table.append(tbody);
  tableWrap.append(table);
  previewBox.append(tableHint, tableWrap);

  const factsDetails = el('details', 'ai-ws-more');
  factsDetails.append(liveEl('summary', '', () => aiT('preview.moreSummary'), updaters));
  const factsBody = el('div', 'ai-ws-more-body');
  const previewFacts = () => presentPreviewFacts(SAMPLE_PREVIEW, aiT);
  factsBody.append(
    liveEl('p', 'ai-ws-note', () => t('ai.previewNote'), updaters),
    factBlock(() => aiT('preview.knownTitle'), () => previewFacts().known),
    factBlock(() => aiT('preview.unknownTitle'), () => previewFacts().unknown),
    factBlock(() => aiT('preview.notForwardedTitle'), () => previewFacts().notForwarded),
  );
  factsDetails.append(factsBody);
  previewBox.append(factsDetails);
  previewSection.append(previewBox);
  examplePanel.append(previewSection);

  const promptsSection = el('section', 'ai-ws-section');
  promptsSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('prompts.title'), updaters),
    liveEl('p', 'ai-ws-lead', () => aiT('prompts.lead'), updaters),
  );
  for (const prompt of EXAMPLE_PROMPTS) {
    const item = el('article', 'ai-ws-prompt');
    item.append(liveEl('h3', '', () => presentPrompt(prompt, aiT).title, updaters));
    item.append(
      createCopyBlock(
        {
          label: () => aiT('prompts.blockLabel'),
          copyLabel: () => aiT('prompts.copyLabel', { title: presentPrompt(prompt, aiT).title }),
          text: () => presentPrompt(prompt, aiT).text,
        },
        signal,
        () => disposed,
        updaters,
      ),
    );
    promptsSection.append(item);
  }
  examplePanel.append(promptsSection);

  const workflowSection = el('section', 'ai-ws-section');
  workflowSection.append(
    liveEl('h2', 'ai-ws-section-title', () => aiT('workflow.title'), updaters),
  );
  const workflowList = el('ul', 'ai-ws-steps');
  liveList(
    workflowList,
    () => WORKFLOW_STEP_KEYS.map((key) => aiT(key)),
    updaters,
  );
  workflowSection.append(workflowList);
  examplePanel.append(workflowSection);

  // ---------- Tabs ----------
  for (const tab of TABS) {
    const button = liveEl('button', 'ai-ws-tab', () => tabLabel(tab.id), updaters);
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

  const unsubscribe = subscribeLocale(() => {
    for (const update of updaters) update();
  });

  return () => {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    controller.abort();
    root.remove();
    tabButtons.clear();
    panels.clear();
  };
}
