/**
 * Focused checks for the AI workspace polish: documentation vs browser-connected wording,
 * unchanged safety copy, copy fallback, keyboard tabs and in-place locale updates.
 * Run from `frontend/`: npm test -- aiWorkspacePolish
 */
import { AI_UI_EN } from './aiUiMessages';

type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const aiTs = read('src/ui/aiWorkspace.ts');
const aiData = read('src/ui/aiWorkspaceData.ts');
const aiMessages = read('src/ui/aiUiMessages.ts');
const aiCss = read('src/styles/aiWorkspace.css');
const compactQuery = '@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

check(
  'header shows one concise guide-only, not-connected status',
  aiTs.includes("aiT('header.status')") &&
    AI_UI_EN['header.status'] === 'Guide only · not connected · read-only' &&
    !aiTs.includes("'Documentation only · runs no commands'") &&
    !aiTs.includes('SAFETY.statusLine'),
);
check(
  'header keeps a concise privacy note while detailed safety stays in disclosure',
  aiTs.includes("aiT('header.privacy')") &&
    AI_UI_EN['header.privacy'] ===
      'Privacy: external AI data can leave your network — use demo data, get permission.' &&
    aiData.includes('presentSafety') &&
    [
      'safety.browser',
      'safety.privacy',
      'safety.package',
      'safety.loopback',
      'safety.assess',
      'safety.replay',
      'safety.changes',
      'safety.changesDetail',
    ].every((key) => key in AI_UI_EN) &&
    [
      'ai.safetyTitle',
      'ai.safetyBrowser',
      'ai.safetyPrivacy',
      'ai.safetyLocal',
      'ai.safetyRecordedReplay',
      'ai.safetyWriteTools',
    ].every((key) => aiTs.includes(`t('${key}')`)),
);
check(
  'MCP prerequisites show a short required summary with full native disclosure',
  aiTs.includes("aiT('mcp.prereq.summary')") &&
    AI_UI_EN['mcp.prereq.summary'] ===
      'Requires uv, Python 3.11+, local INGEST_TOKEN auth and a local synthetic-only DATABASE_URL.' &&
    aiTs.includes("el('details', 'ai-ws-prereq-details')") &&
    aiTs.includes("aiT('mcp.prereq.details', { count: PREREQUISITES.length })") &&
    aiTs.includes('presentPrerequisites(aiT)') &&
    aiTs.includes("aiT('mcp.backend.label')") &&
    aiTs.includes('BACKEND_COMMAND'),
);
check(
  'copy block keeps clipboard attempt and manual selection fallback',
  aiTs.includes('navigator.clipboard.writeText(text)') &&
    aiTs.includes("t('ai.copyUnavailable')") &&
    aiTs.includes('code.focus();') &&
    aiTs.includes('code.select();') &&
    aiTs.includes('if (code.value === next) return;') &&
    aiTs.includes('subscribeLocale(') &&
    aiTs.includes('status.dataset.state'),
);
check(
  'copy block wraps and content-fits readonly commands without ResizeObserver loops',
  aiTs.includes("code.wrap = 'soft'") &&
    aiTs.includes('const fitCode = (): void => {') &&
    aiTs.includes("code.style.height = 'auto';") &&
    aiTs.includes('code.style.height = `${code.scrollHeight}px`;') &&
    aiTs.includes('if (width <= 0 || width === observedWidth) return;') &&
    aiTs.includes('observer.observe(block)') &&
    aiTs.includes('observer.disconnect()') &&
    /\.ai-ws-code \{[\s\S]*?white-space: pre-wrap;[\s\S]*?overflow-wrap: anywhere;[\s\S]*?overflow-x: hidden;/.test(aiCss) &&
    /\.ai-ws-copy-btn \{[\s\S]*?min-height: 44px;/.test(aiCss),
);
check(
  'privacy note uses the existing info icon and plain neutral surface',
  aiTs.includes("import { icon } from './icons';") &&
    aiTs.includes("createContextualFragment(icon('info', 14))") &&
    aiTs.includes("aiT('header.privacy')") &&
    /\.ai-ws-privacy-icon \{[\s\S]*?color: var\(--ai-synthetic\);/.test(aiCss) &&
    !/\.ai-ws-privacyline \{[^}]*border-left:/.test(aiCss),
);
check(
  'tabs keep roving tabindex and arrow/Home/End keys',
  aiTs.includes("button.setAttribute('role', 'tab')") &&
    aiTs.includes("event.key === 'ArrowRight'") &&
    aiTs.includes("event.key === 'Home'") &&
    aiTs.includes("event.key === 'End'") &&
    aiTs.includes('selectTab(TABS[nextIndex].id, true)') &&
    aiTs.includes("t('ai.tabsLabel')") &&
    aiTs.includes("aiT('tabs.skills')") &&
    aiTs.includes("'ai.tabMcp'") &&
    aiTs.includes("'ai.tabExample'"),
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
    aiTs.includes("mix.setAttribute('aria-hidden', 'true')"),
);
check(
  'AI modules add no network, storage or process calls',
  [aiTs, aiData, aiMessages].every(
    (source) =>
      !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|child_process/.test(
        source,
      ),
  ),
);
check(
  'locale is read at mount and repainted in place without remounting or resetting clipboard status',
  aiTs.includes('root.dataset.locale = getLocale()') &&
    aiTs.includes('updaters.push(refreshStatus)') &&
    aiTs.includes('const state = status.dataset.state') &&
    aiTs.includes('unsubscribe();') &&
    aiMessages.includes('getLocale()') &&
    !aiTs.includes('root.replaceChildren') &&
    !aiTs.includes('innerHTML') &&
    !aiTs.includes('setLocale(') &&
    !aiTs.includes('initI18n('),
);
check(
  'MCP reference lists are folded while essential caveats stay visible',
  aiTs.includes("aiT('header.subtitle')") &&
    aiTs.includes("aiT('skills.writeOff')") &&
    aiTs.includes("aiT('mcp.setup.notes'") &&
    aiTs.includes("aiT('mcp.tools.toggle'") &&
    aiTs.includes("aiT('mcp.changes.toggle'") &&
    aiTs.includes("aiT('mcp.changes.warning')") &&
    aiTs.includes("aiT('header.status')") &&
    aiTs.includes("aiT('header.privacy')"),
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
