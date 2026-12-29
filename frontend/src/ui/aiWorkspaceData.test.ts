/**
 * Pure checks for the AI integrations workspace data and deterministic synthetic preview.
 * Plain script, same style as replayMath.test.ts. Run from frontend/:
 *   npm test -- aiWorkspace
 */
import type { SecurityEvent, Severity } from '../types/contract';
import {
  BACKEND_COMMAND,
  DEFAULT_READ_TOOLS,
  DEMO_EVENTS,
  DISABLED_CHANGE_TOOLS,
  EXAMPLE_PROMPTS,
  PREREQUISITES,
  PREVIEW_LABEL,
  PREVIEW_NOTE,
  SAMPLE_PREVIEW,
  SAFETY,
  SETUP_SNIPPETS,
  SKILLS,
  SKILL_INSTALL_SNIPPETS,
  TABS,
  buildSamplePreview,
  normalizeSeverity,
  presentChangeTool,
  presentInstallSnippet,
  presentPreviewFacts,
  presentPrompt,
  presentSafety,
  presentSetupSnippet,
  presentSkill,
  presentTool,
  toolTag,
} from './aiWorkspaceData';
import { translateAiUi, type AiUiText } from './aiUiMessages';

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}
function equal(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `got ${a}\n     expected ${e}`);
}

// ---- preview from the existing synthetic fixture
equal('preview total', SAMPLE_PREVIEW.total, 39);
equal(
  'preview severity counts',
  SAMPLE_PREVIEW.bySeverity,
  { info: 0, low: 6, medium: 4, high: 17, critical: 12 },
);
equal('preview high + critical count', SAMPLE_PREVIEW.highCritical, 29);
equal('preview first timestamp', SAMPLE_PREVIEW.firstTs, '2026-03-12T09:00:01.000Z');
equal('preview last timestamp', SAMPLE_PREVIEW.lastTs, '2026-03-12T09:01:00.000Z');
equal(
  'preview selected events',
  SAMPLE_PREVIEW.selected.map((event) => [event.id, event.ts, event.severity, event.type, event.targetAssetId]),
  [
    ['demo-0009', '2026-03-12T09:00:14.000Z', 'high', 'credential_attack', 'asset-akimat-portal'],
    ['demo-0010', '2026-03-12T09:00:15.000Z', 'high', 'credential_attack', 'asset-akimat-portal'],
    ['demo-0023', '2026-03-12T09:00:37.000Z', 'critical', 'data_exfiltration', 'asset-citizen-registry-db'],
    ['demo-0024', '2026-03-12T09:00:38.000Z', 'critical', 'data_exfiltration', 'asset-citizen-registry-db'],
  ],
);
check(
  'preview timestamps are UTC ISO-8601',
  SAMPLE_PREVIEW.selected.every((event) => event.ts.endsWith('Z') && new Date(event.ts).toISOString() === event.ts),
);
equal(
  'preview selected keys exclude raw fields',
  [...new Set(SAMPLE_PREVIEW.selected.flatMap((event) => Object.keys(event)))].sort(),
  ['id', 'severity', 'targetAssetId', 'ts', 'type'],
);
check('preview label marks local, deterministic, synthetic, not live/AI', /Local deterministic synthetic preview/.test(PREVIEW_LABEL) && /not live/.test(PREVIEW_LABEL) && /not AI/.test(PREVIEW_LABEL));
check('preview note says this preview makes no network or AI request', /no network or AI request/.test(PREVIEW_NOTE));
equal('preview synthetic flag', SAMPLE_PREVIEW.synthetic, true);
check(
  'preview known lists counts and selected ids',
  SAMPLE_PREVIEW.known.join(' ').includes('39 synthetic events') &&
    SAMPLE_PREVIEW.known.join(' ').includes('17 high and 12 critical') &&
    SAMPLE_PREVIEW.known.join(' ').includes('demo-0009'),
);
check(
  'preview unknown notes no live data, no lookup, no path and no AI request',
  SAMPLE_PREVIEW.unknown.join(' ').includes('No live backend state') &&
    SAMPLE_PREVIEW.unknown.join(' ').includes('not stored') &&
    SAMPLE_PREVIEW.unknown.join(' ').includes('No attack path') &&
    SAMPLE_PREVIEW.unknown.join(' ').includes('makes no AI request'),
);
check(
  'preview does not carry raw log values or network details from the fixture',
  !JSON.stringify(SAMPLE_PREVIEW).includes('recon against egov-portal') &&
    !JSON.stringify(SAMPLE_PREVIEW).includes('203.0.113.51') &&
    !JSON.stringify(SAMPLE_PREVIEW).includes('10.10.4.21') &&
    !JSON.stringify(SAMPLE_PREVIEW).includes('demo-scenario') &&
    !JSON.stringify(SAMPLE_PREVIEW).includes('T1595') &&
    !JSON.stringify(SAMPLE_PREVIEW).includes('risk_delta') &&
    !JSON.stringify(SAMPLE_PREVIEW).includes('"description"'),
);
equal(
  'preview is deterministic under input reordering',
  buildSamplePreview([...DEMO_EVENTS].reverse()),
  SAMPLE_PREVIEW,
);

// ---- preview edge cases
function fakeEvent(id: string, ts: string, severity: unknown, type = 'recon'): SecurityEvent {
  return {
    id,
    ts,
    type,
    severity: severity as Severity,
    src: { ip: null, host: null, asset_id: null },
    dst: { ip: null, host: null, asset_id: null },
    description: null,
    mitre: null,
    risk_delta: null,
    raw_source: 'test',
    meta: {},
  };
}
equal('unknown severity degrades to info', normalizeSeverity('strange'), 'info');
equal('known severity is kept', normalizeSeverity('critical'), 'critical');
const empty = buildSamplePreview([]);
equal('empty preview counts', [empty.total, empty.highCritical, empty.selected.length, empty.firstTs, empty.lastTs], [0, 0, 0, null, null]);
check('empty preview still states no AI/path', empty.unknown.join(' ').includes('No attack path'));
const mixed = buildSamplePreview([
  fakeEvent('b', '2026-03-12T09:00:02Z', 'high', 'port_scan'),
  fakeEvent('a', '2026-03-12T09:00:01Z', 'critical', 'ransomware'),
  fakeEvent('c', '2026-03-12T09:00:03Z', 'weird', 'other'),
]);
equal('unknown severity counted as info', mixed.bySeverity, { info: 1, low: 0, medium: 0, high: 1, critical: 1 });
equal('selection is chronological', mixed.selected.map((event) => event.id), ['a', 'b']);

// ---- tabs, tools and skills
equal('tab order is Skills, MCP, Example', TABS.map((tab) => tab.label), ['Skills', 'MCP', 'Example']);
equal(
  'five default read-only tools are named',
  DEFAULT_READ_TOOLS.map((tool) => tool.name),
  ['get_overview', 'search_events', 'get_device', 'investigate_event', 'assess_event'],
);
const assess = DEFAULT_READ_TOOLS.find((tool) => tool.name === 'assess_event');
check(
  'assess_event explains optional backend AI forwarding and cost',
  Boolean(assess?.caution) &&
    /may forward/i.test(assess?.caution ?? '') &&
    /cost money/.test(assess?.caution ?? '') &&
    /optional backend AI analysis/.test(assess?.caution ?? ''),
);
check(
  'read-only tools do not overlap disabled change tools',
  DEFAULT_READ_TOOLS.every((tool) => !DISABLED_CHANGE_TOOLS.some((change) => change.name === tool.name)),
);
equal(
  'three change tools are marked disabled',
  DISABLED_CHANGE_TOOLS.map((tool) => tool.name),
  ['update_device', 'set_cve_patched', 'check_device_cves'],
);
equal('four skills are present in order', SKILLS.map((skill) => skill.id), ['triage', 'investigate', 'report', 'record-fix']);
const recordFix = SKILLS.find((skill) => skill.id === 'record-fix');
check(
  'record-fix is marked disabled, local-only and non-device-changing',
  Boolean(recordFix?.warning) &&
    /disabled by default/.test(recordFix?.warning ?? '') &&
    /never enables/.test(recordFix?.warning ?? '') &&
    /Human-reviewed local tracking only/.test(recordFix?.warning ?? '') &&
    /does not alter real devices/.test(recordFix?.warning ?? ''),
);
check(
  'every skill has a workflow and limits',
  SKILLS.every((skill) => skill.steps.length > 0 && skill.limits.length > 0 && skill.folder.startsWith('mcp-server/skills/')),
);

// ---- setup snippets and prompts stay local, read-only and non-enabling
equal('four client setup snippets exist', SETUP_SNIPPETS.map((snippet) => snippet.id), ['claude-code', 'codex', 'opencode', 'cursor']);
const claude = SETUP_SNIPPETS.find((snippet) => snippet.id === 'claude-code');
const codex = SETUP_SNIPPETS.find((snippet) => snippet.id === 'codex');
const opencode = SETUP_SNIPPETS.find((snippet) => snippet.id === 'opencode');
const cursor = SETUP_SNIPPETS.find((snippet) => snippet.id === 'cursor');
check(
  'Claude Code command pins loopback and changes false with quoted path',
  Boolean(claude) &&
    claude?.text.includes('claude mcp add --scope user threatscope') === true &&
    claude?.text.includes('--env THREATSCOPE_API_URL=http://127.0.0.1:8000') === true &&
    claude?.text.includes('--env THREATSCOPE_ALLOW_CHANGES=false') === true &&
    claude?.text.includes('uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp') === true,
);
check(
  'Codex command pins env in the stdio command with quoted path',
  Boolean(codex) &&
    codex?.text === 'codex mcp add threatscope -- env THREATSCOPE_API_URL=http://127.0.0.1:8000 THREATSCOPE_ALLOW_CHANGES=false uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp',
);
check(
  'OpenCode v2 project-local command matches official syntax',
  Boolean(opencode) &&
    opencode?.text ===
      'opencode mcp add threatscope --env THREATSCOPE_API_URL=http://127.0.0.1:8000 --env THREATSCOPE_ALLOW_CHANGES=false -- uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp' &&
    /project-local/.test(opencode?.note ?? ''),
);
let cursorConfig: unknown = null;
try {
  cursorConfig = JSON.parse(cursor?.text ?? '');
} catch {
  cursorConfig = null;
}
equal(
  'Cursor config is valid JSON with false changes and loopback API',
  cursorConfig,
  {
    mcpServers: {
      threatscope: {
        command: 'uv',
        args: ['run', '--directory', '/path/to/threatscope/mcp-server', 'threatscope-mcp'],
        env: { THREATSCOPE_ALLOW_CHANGES: 'false', THREATSCOPE_API_URL: 'http://127.0.0.1:8000' },
      },
    },
  },
);
const cliSnippets = SETUP_SNIPPETS.filter((snippet) => snippet.language === 'bash');
check(
  'every CLI command pins loopback and changes false and quotes the placeholder path',
  cliSnippets.length === 3 &&
    cliSnippets.every(
      (snippet) =>
        snippet.text.includes('THREATSCOPE_API_URL=http://127.0.0.1:8000') &&
        snippet.text.includes('THREATSCOPE_ALLOW_CHANGES=false') &&
        snippet.text.includes('"/path/to/threatscope/mcp-server"'),
    ),
);
const setupText = SETUP_SNIPPETS.map((snippet) => `${snippet.text}\n${snippet.note}`).join('\n');
check('setup never shows the write-enabling value', !setupText.includes('THREATSCOPE_ALLOW_CHANGES=true'));
check(
  'setup references only the loopback API, never a remote URL',
  setupText.replaceAll('http://127.0.0.1:8000', '').search(/https?:\/\//) === -1,
);
check(
  'setup notes keep changes off or false',
  SETUP_SNIPPETS.every((snippet) => /off|false/i.test(snippet.note)),
);
check(
  'prerequisites cover uv, Python 3.11+, Python 3.12 fallback and local backend without AI analysis',
  PREREQUISITES.join(' ').includes('uv') &&
    PREREQUISITES.join(' ').includes('Python 3.11+') &&
    PREREQUISITES.join(' ').includes('--python 3.12') &&
    PREREQUISITES.join(' ').includes('AI_ANALYSIS=false make backend') &&
    PREREQUISITES.join(' ').includes('disables optional backend AI analysis') &&
    PREREQUISITES.join(' ').includes('not a live connection') &&
    BACKEND_COMMAND === 'AI_ANALYSIS=false make backend',
);
check(
  'prerequisites require existing private local INGEST_TOKEN auth by default',
  PREREQUISITES.join(' ').includes('Existing private local INGEST_TOKEN auth configuration') &&
    PREREQUISITES.join(' ').includes('startup requires it by default') &&
    !/DEMO_FEED|ALLOW_UNAUTHENTICATED_INGEST|generate|bypass/i.test(PREREQUISITES.join(' ')),
);
check(
  'prerequisites require a separate local synthetic/demo-only DATABASE_URL, never production or real records',
  PREREQUISITES.join(' ').includes('separate local synthetic/demo-only database configured via DATABASE_URL') &&
    PREREQUISITES.join(' ').includes('never production or real records'),
);
check(
  'skill install commands target documented folders, include OpenCode and quote the placeholder path',
  SKILL_INSTALL_SNIPPETS.length === 2 &&
    SKILL_INSTALL_SNIPPETS.some((snippet) => snippet.text.includes('~/.claude/skills/')) &&
    SKILL_INSTALL_SNIPPETS.some((snippet) => snippet.text.includes('~/.agents/skills/')) &&
    SKILL_INSTALL_SNIPPETS.some((snippet) => /OpenCode/.test(snippet.target)) &&
    SKILL_INSTALL_SNIPPETS.every(
      (snippet) =>
        snippet.text.includes('"/path/to/threatscope/mcp-server/skills/"') &&
        snippet.text.includes('threatscope-*'),
    ),
);
check(
  'example prompt titles are unique for distinct accessible labels',
  new Set(EXAMPLE_PROMPTS.map((prompt) => prompt.title)).size === EXAMPLE_PROMPTS.length,
);
check('example prompts are short', EXAMPLE_PROMPTS.every((prompt) => prompt.text.length <= 300));
check(
  'example prompts stay read-only and avoid assess_event',
  EXAMPLE_PROMPTS.every((prompt) => {
    const text = prompt.text.toLowerCase();
    const restrictsAssess = text.includes('do not call assess_event') || text.includes('use get_device only');
    const restrictsChanges = text.includes('do not call assess_event or any change tool') ||
      text.includes('use get_device only and change nothing') ||
      text.includes('change anything');
    return restrictsAssess && restrictsChanges;
  }),
);
const promptText = EXAMPLE_PROMPTS.map((prompt) => prompt.text).join('\n');
check(
  'prompts contain no write tool requests or write-enabling instructions',
  !/update_device|set_cve_patched|check_device_cves/.test(promptText) &&
    !promptText.includes('THREATSCOPE_ALLOW_CHANGES'),
);

// ---- safety copy is explicit and honest
check(
  'status line says not connected in browser and read-only',
  /not connected in this browser/i.test(SAFETY.statusLine) && /read-only/i.test(SAFETY.statusLine),
);
check(
  'safety copy says browser is not connected and has no live tools',
  /not connected/i.test(SAFETY.browserTitle) &&
    /cannot start or connect/.test(SAFETY.browserBoundary) &&
    /no live tools are available/.test(SAFETY.browserBoundary) &&
    /no network requests/.test(SAFETY.browserBoundary),
);
check(
  'privacy warning says external model data can leave local network',
  /can leave your local network/.test(SAFETY.privacy) &&
    /external AI model/.test(SAFETY.privacy) &&
    /get permission/.test(SAFETY.privacy) &&
    /can leave your local network/.test(SAFETY.privacyBrief),
);
check(
  'local package exists as Python 3.11+ stdio MCP and guide pins loopback without claiming package enforcement',
  /Python 3\.11\+ stdio MCP package exists/.test(SAFETY.package) &&
    /guide pins THREATSCOPE_API_URL/.test(SAFETY.loopback) &&
    /127\.0\.0\.1:8000/.test(SAFETY.loopback) &&
    /does not enforce loopback for all reads/.test(SAFETY.loopback),
);
check(
  'replay limitation is stated',
  /not stored/.test(SAFETY.replay) && /cannot look them up/.test(SAFETY.replay),
);
check(
  'writes are off by default and never enabled by workspace',
  /disabled by default/.test(SAFETY.changes) &&
    /never enables them/.test(SAFETY.changes) &&
    /does not alter real devices/.test(SAFETY.changes),
);
check(
  'all workspace copy avoids the write-enabling string',
  !JSON.stringify({ SKILLS, SAFETY, SETUP_SNIPPETS, EXAMPLE_PROMPTS, PREREQUISITES }).includes('THREATSCOPE_ALLOW_CHANGES=true'),
);

// ---- localized presentation helpers keep raw data but localize prose
const enText: AiUiText = (key, params) => translateAiUi('en', key, params);
const ruText: AiUiText = (key, params) => translateAiUi('ru', key, params);
const kkText: AiUiText = (key, params) => translateAiUi('kk', key, params);
equal(
  'localized safety helper matches EN SAFETY and translates RU/KK',
  [
    presentSafety(enText).browserBoundary,
    presentSafety(ruText).browserBoundary !== SAFETY.browserBoundary,
    presentSafety(kkText).browserBoundary !== SAFETY.browserBoundary,
  ],
  [SAFETY.browserBoundary, true, true],
);
equal(
  'localized preview facts keep EN parity and translate RU/KK',
  [
    presentPreviewFacts(SAMPLE_PREVIEW, enText),
    presentPreviewFacts(SAMPLE_PREVIEW, ruText).known[0] !== SAMPLE_PREVIEW.known[0],
    presentPreviewFacts(SAMPLE_PREVIEW, kkText).known[0] !== SAMPLE_PREVIEW.known[0],
  ],
  [{ known: SAMPLE_PREVIEW.known, unknown: SAMPLE_PREVIEW.unknown, notForwarded: SAMPLE_PREVIEW.notForwarded }, true, true],
);
const firstSkill = SKILLS[0];
const presentedSkill = presentSkill(firstSkill, ruText);
check(
  'localized skill keeps raw id/name/folder and translates prose',
  presentedSkill.id === firstSkill.id &&
    presentedSkill.name === firstSkill.name &&
    presentedSkill.folder === firstSkill.folder &&
    presentedSkill.summary !== firstSkill.summary &&
    presentedSkill.steps.length === firstSkill.steps.length &&
    presentedSkill.limits.length === firstSkill.limits.length,
);
const assessTool = DEFAULT_READ_TOOLS.find((tool) => tool.name === 'assess_event')!;
check(
  'localized tool keeps raw name and localized caution/tag',
  presentTool(assessTool, kkText).name === 'assess_event' &&
    presentTool(assessTool, kkText).caution !== assessTool.caution &&
    toolTag(assessTool, enText) === 'Read-only · may forward' &&
    toolTag(assessTool, ruText) !== 'Read-only · may forward',
);
check(
  'localized setup/install/prompt keep copy bytes and localized labels',
  SETUP_SNIPPETS.every(
    (snippet) =>
      presentSetupSnippet(snippet, ruText).text === snippet.text &&
      presentSetupSnippet(snippet, ruText).label !== snippet.label,
  ) &&
    SKILL_INSTALL_SNIPPETS.every(
      (snippet) =>
        presentInstallSnippet(snippet, kkText).text === snippet.text &&
        presentInstallSnippet(snippet, kkText).label !== snippet.label,
    ) &&
    EXAMPLE_PROMPTS.every(
      (prompt) =>
        presentPrompt(prompt, ruText).title !== prompt.title &&
        presentPrompt(prompt, ruText).text !== prompt.text &&
        presentPrompt(prompt, ruText).id === prompt.id,
    ) &&
    DISABLED_CHANGE_TOOLS.every(
      (tool) => presentChangeTool(tool, kkText).name === tool.name && presentChangeTool(tool, kkText).summary !== tool.summary,
    ),
);

if (failures > 0) throw new Error(`${failures} AI workspace check(s) failed`);
console.log('all AI workspace data checks passed');
