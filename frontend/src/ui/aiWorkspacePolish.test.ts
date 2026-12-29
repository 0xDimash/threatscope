export {};

/**
 * Focused checks for the AI workspace polish: documentation vs browser-connected wording,
 * unchanged safety copy, copy fallback and keyboard tabs.
 * Run from `frontend/`: npm test -- aiWorkspacePolish
 */
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const aiTs = read('src/ui/aiWorkspace.ts');
const aiCss = read('src/styles/aiWorkspace.css');
const compactQuery = '@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

check(
  'header shows one concise guide-only, not-connected status',
  aiTs.includes("document.createTextNode('Guide only · not connected · read-only')") &&
    !aiTs.includes("'Documentation only · runs no commands'") &&
    !aiTs.includes('SAFETY.statusLine'),
);
check(
  'header keeps a concise privacy note while detailed safety stays in disclosure',
  aiTs.includes('Privacy: external AI data can leave your network — use demo data, get permission.') &&
    ['browserBoundary', 'privacy', 'assess', 'replay', 'changes', 'changesDetail', 'package', 'loopback'].every(
      (key) => aiTs.includes(`SAFETY.${key}`),
    ),
);
check(
  'MCP prerequisites show a short required summary with full native disclosure',
  aiTs.includes(
    'Requires uv, Python 3.11+, local INGEST_TOKEN auth and a local synthetic-only DATABASE_URL.',
  ) &&
    aiTs.includes("el('details', 'ai-ws-prereq-details')") &&
    aiTs.includes('bulletList(PREREQUISITES, \'ai-ws-prereq\')') &&
    aiTs.includes('`Full requirements (${PREREQUISITES.length})`') &&
    aiTs.includes("createCopyBlock('Local backend command', BACKEND_COMMAND"),
);
check(
  'copy block keeps clipboard attempt and manual selection fallback',
  aiTs.includes('navigator.clipboard.writeText(text)') &&
    aiTs.includes('Clipboard unavailable. The read-only text is selected — press Ctrl/Cmd+C to copy it manually.') &&
    aiTs.includes('code.focus();') &&
    aiTs.includes('code.select();'),
);
check(
  'tabs keep roving tabindex and arrow/Home/End keys',
  aiTs.includes("button.setAttribute('role', 'tab')") &&
    aiTs.includes("event.key === 'ArrowRight'") &&
    aiTs.includes("event.key === 'Home'") &&
    aiTs.includes("event.key === 'End'") &&
    aiTs.includes('selectTab(TABS[nextIndex].id, true)'),
);
check(
  'every snippet, skill, tool, prompt and tab list is still rendered',
  [
    'for (const skill of SKILLS)',
    'for (const snippet of SKILL_INSTALL_SNIPPETS)',
    'for (const snippet of SETUP_SNIPPETS)',
    'for (const tool of DEFAULT_READ_TOOLS)',
    'for (const tool of DISABLED_CHANGE_TOOLS)',
    'for (const prompt of EXAMPLE_PROMPTS)',
    'for (const tab of TABS)',
  ].every((snippet) => aiTs.includes(snippet)),
);
check(
  'preview severity mix uses fixture counts only',
  aiTs.includes('SAMPLE_PREVIEW.total > 0') &&
    aiTs.includes('SAMPLE_PREVIEW.bySeverity[severity]') &&
    aiTs.includes('mix.setAttribute(\'aria-hidden\', \'true\')'),
);
check(
  'AI module adds no network, storage or process calls',
  !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB/.test(aiTs),
);
check(
  'AI styles keep flat underline tabs, compact 44px controls and no gradient',
  aiCss.includes(compactQuery) &&
    aiCss.includes('box-shadow: inset 0 -2px 0 var(--ai-accent)') &&
    /\.ai-ws-more > summary \{[\s\S]*?min-height: 44px;/.test(aiCss.slice(aiCss.indexOf(compactQuery))) &&
    !/gradient\(/.test(aiCss),
);
check(
  'AI styles keep shell tokens and old blue palette removed',
  aiCss.includes('var(--surface-1') &&
    aiCss.includes('var(--accent') &&
    !/#8cc2ff|#b5d7ff|#08131f|#35506f|#0f1a28|#cfe3ff/.test(aiCss),
);

if (failures > 0) throw new Error(`${failures} AI workspace polish check(s) failed`);
console.log('aiWorkspacePolish: ok');
