/**
 * Local AI workspace dictionary guards: EN/RU/KK parity, placeholder parity, translation
 * coverage, exact technical-token/command preservation and source egress guards.
 * Run from `frontend/`: npm test -- aiUiMessages
 */
import { getLocale, setLocale, translate, type Locale } from '../i18n';
import {
  AI_UI_DICTIONARIES,
  AI_UI_EN,
  AI_UI_KK,
  AI_UI_RU,
  aiT,
  translateAiUi,
  type AiUiDictionary,
  type AiUiKey,
  type AiUiText,
} from './aiUiMessages';
import {
  BACKEND_COMMAND,
  DEFAULT_READ_TOOLS,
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
} from './aiWorkspaceData';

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

const textFor = (locale: Locale): AiUiText => (key, params) => translateAiUi(locale, key, params);
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
const keysOf = (dict: AiUiDictionary): string[] => Object.keys(dict).sort();

const enKeys = keysOf(AI_UI_EN);
equal('RU has exactly the EN keys', keysOf(AI_UI_RU), enKeys);
equal('KK has exactly the EN keys', keysOf(AI_UI_KK), enKeys);
equal('dictionary table covers en/ru/kk', Object.keys(AI_UI_DICTIONARIES).sort(), ['en', 'kk', 'ru']);
check('dictionary keys are flat and non-empty', enKeys.length > 100 && enKeys.every((key) => /^[A-Za-z0-9._-]+$/.test(key)));

for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = AI_UI_DICTIONARIES[locale];
  const problems: string[] = [];
  for (const key of enKeys) {
    const value = dict[key as AiUiKey];
    if (typeof value !== 'string' || !value.trim()) problems.push(`${key}: empty`);
    if (typeof value === 'string' && /[<>]/.test(value)) problems.push(`${key}: HTML-like text`);
  }
  check(`${locale} values are non-empty plain text`, problems.length === 0, problems.join('; '));
}

for (const locale of ['ru', 'kk'] as const) {
  const dict = AI_UI_DICTIONARIES[locale];
  const placeholderProblems: string[] = [];
  const untranslated: string[] = [];
  for (const key of enKeys) {
    const enText = AI_UI_EN[key as AiUiKey];
    const localText = dict[key as AiUiKey];
    if (JSON.stringify(placeholders(enText)) !== JSON.stringify(placeholders(localText))) {
      placeholderProblems.push(`${key}: [${placeholders(localText)}] vs [${placeholders(enText)}]`);
    }
    if (localText === enText) untranslated.push(key);
  }
  check(`${locale} placeholders match EN`, placeholderProblems.length === 0, placeholderProblems.join('; '));
  check(`${locale} translates every local key`, untranslated.length === 0, untranslated.join(', '));
}

// Localized severity controls use Room terminology; RU exposed copy uses model-based reachability.
equal('RU severity column label', AI_UI_RU['preview.col.severity'], 'Серьёзность');
equal('KK severity column label', AI_UI_KK['preview.col.severity'], 'Ауырлық');
check(
  'RU preview severity summary uses severity term and keeps counts',
  presentPreviewFacts(SAMPLE_PREVIEW, textFor('ru')).known[1].startsWith('Высокая серьёзность: ') &&
    presentPreviewFacts(SAMPLE_PREVIEW, textFor('ru')).known[1].includes('критическая:'),
);
check(
  'KK preview severity summary uses severity term and keeps counts',
  presentPreviewFacts(SAMPLE_PREVIEW, textFor('kk')).known[1].startsWith('Жоғары ауырлық: ') &&
    presentPreviewFacts(SAMPLE_PREVIEW, textFor('kk')).known[1].includes('сыни:'),
);
const ruInvestigateTool = presentTool(
  DEFAULT_READ_TOOLS.find((tool) => tool.name === 'investigate_event')!,
  textFor('ru'),
);
equal(
  'RU investigate tool uses model-based reachable neighbours and keeps uncertainty',
  ruInvestigateTool.summary,
  'Расчётный вероятный физический и логический путь, достижимые соседи и статус CVE для одного сохранённого события. Не наблюдение; достижимость не означает атаку.',
);
const ruInvestigateSkill = presentSkill(SKILLS.find((skill) => skill.id === 'investigate')!, textFor('ru'));
check(
  'RU investigate skill step uses model-based reachable devices',
  ruInvestigateSkill.steps[1].includes('достижимых устройств') &&
    !ruInvestigateSkill.steps[1].includes('открытых устройств'),
);
const ruInvestigatePrompt = presentPrompt(
  EXAMPLE_PROMPTS.find((prompt) => prompt.id === 'investigate')!,
  textFor('ru'),
);
check('RU investigate prompt uses severity terminology', ruInvestigatePrompt.text.includes('наибольшей серьёзности'));
check(
  'device importance wording is not conflated with event severity',
  AI_UI_RU['skill.triage.step.3'].includes('важность устройства') &&
    AI_UI_KK['skill.triage.step.3'].includes('құрылғы маңыздылығы'),
);

// English local copy stays byte-identical to the canonical guide data.
const enText = textFor('en');
equal('EN header status is guide-only and not connected', AI_UI_EN['header.status'], 'Guide only · not connected · read-only');
equal(
  'EN header privacy keeps the external-data warning',
  AI_UI_EN['header.privacy'],
  'Privacy: external AI data can leave your network — use demo data, get permission.',
);
equal(
  'EN safety fields match SAFETY verbatim',
  presentSafety(enText),
  {
    browserBoundary: SAFETY.browserBoundary,
    privacy: SAFETY.privacy,
    package: SAFETY.package,
    loopback: SAFETY.loopback,
    assess: SAFETY.assess,
    replay: SAFETY.replay,
    changes: SAFETY.changes,
    changesDetail: SAFETY.changesDetail,
  },
);
equal(
  'EN preview facts match buildSamplePreview verbatim',
  presentPreviewFacts(SAMPLE_PREVIEW, enText),
  { known: SAMPLE_PREVIEW.known, unknown: SAMPLE_PREVIEW.unknown, notForwarded: SAMPLE_PREVIEW.notForwarded },
);
equal('EN preview label matches foundation key', translate('en', 'ai.previewLabel'), PREVIEW_LABEL);
equal('EN preview note matches foundation key', translate('en', 'ai.previewNote'), PREVIEW_NOTE);
equal('EN prerequisites match PREREQUISITES', presentPrerequisites(enText), PREREQUISITES);
equal('EN tabs use Skills locally and foundation MCP/Example', [AI_UI_EN['tabs.skills'], translate('en', 'ai.tabMcp'), translate('en', 'ai.tabExample')], TABS.map((tab) => tab.label));

for (const tool of DEFAULT_READ_TOOLS) {
  const presented = presentTool(tool, enText);
  equal(`EN tool ${tool.name} summary/caution unchanged`, [presented.summary, presented.caution], [tool.summary, tool.caution]);
  check(`EN tool ${tool.name} tag is honest`, toolTag(tool, enText) === (tool.caution ? 'Read-only · may forward' : 'Read-only'));
}
for (const tool of DISABLED_CHANGE_TOOLS) {
  equal(`EN change tool ${tool.name} summary unchanged`, presentChangeTool(tool, enText).summary, tool.summary);
}
for (const skill of SKILLS) {
  const presented = presentSkill(skill, enText);
  equal(`EN skill ${skill.id} prose unchanged`, [presented.summary, presented.warning, presented.steps, presented.limits], [skill.summary, skill.warning, skill.steps, skill.limits]);
}
for (const snippet of SETUP_SNIPPETS) {
  const presented = presentSetupSnippet(snippet, enText);
  equal(`EN setup ${snippet.id} label/note unchanged`, [presented.label, presented.note], [snippet.label, snippet.note]);
}
for (const snippet of SKILL_INSTALL_SNIPPETS) {
  equal(`EN install ${snippet.id} label unchanged`, presentInstallSnippet(snippet, enText).label, snippet.label);
}
for (const prompt of EXAMPLE_PROMPTS) {
  const presented = presentPrompt(prompt, enText);
  equal(`EN prompt ${prompt.id} title/text unchanged`, [presented.title, presented.text], [prompt.title, prompt.text]);
}

// Commands, config and paths stay byte-identical in every locale.
equal('backend command is unchanged', BACKEND_COMMAND, 'AI_ANALYSIS=false make backend');
equal(
  'setup command/config texts are unchanged',
  SETUP_SNIPPETS.map((snippet) => snippet.text),
  [
    'claude mcp add --scope user threatscope --env THREATSCOPE_API_URL=http://127.0.0.1:8000 --env THREATSCOPE_ALLOW_CHANGES=false -- uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp',
    'codex mcp add threatscope -- env THREATSCOPE_API_URL=http://127.0.0.1:8000 THREATSCOPE_ALLOW_CHANGES=false uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp',
    'opencode mcp add threatscope --env THREATSCOPE_API_URL=http://127.0.0.1:8000 --env THREATSCOPE_ALLOW_CHANGES=false -- uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp',
    `{
  "mcpServers": {
    "threatscope": {
      "command": "uv",
      "args": ["run", "--directory", "/path/to/threatscope/mcp-server", "threatscope-mcp"],
      "env": {
        "THREATSCOPE_ALLOW_CHANGES": "false",
        "THREATSCOPE_API_URL": "http://127.0.0.1:8000"
      }
    }
  }
}`,
  ],
);
equal(
  'skill install commands are unchanged',
  SKILL_INSTALL_SNIPPETS.map((snippet) => snippet.text),
  [
    'mkdir -p ~/.claude/skills && cp -R "/path/to/threatscope/mcp-server/skills/"threatscope-* ~/.claude/skills/',
    'mkdir -p ~/.agents/skills && cp -R "/path/to/threatscope/mcp-server/skills/"threatscope-* ~/.agents/skills/',
  ],
);

for (const locale of ['en', 'ru', 'kk'] as const) {
  const text = textFor(locale);
  for (const snippet of SETUP_SNIPPETS) {
    check(
      `${locale} setup ${snippet.id} keeps raw command bytes and identifiers`,
      presentSetupSnippet(snippet, text).text === snippet.text &&
        presentSetupSnippet(snippet, text).id === snippet.id &&
        presentSetupSnippet(snippet, text).target === snippet.target,
    );
  }
  for (const snippet of SKILL_INSTALL_SNIPPETS) {
    check(
      `${locale} install ${snippet.id} keeps raw command bytes and identifiers`,
      presentInstallSnippet(snippet, text).text === snippet.text &&
        presentInstallSnippet(snippet, text).id === snippet.id &&
        presentInstallSnippet(snippet, text).target === snippet.target,
    );
  }
  for (const skill of SKILLS) {
    const presented = presentSkill(skill, text);
    check(
      `${locale} skill ${skill.id} keeps id/name/folder raw`,
      presented.id === skill.id && presented.name === skill.name && presented.folder === skill.folder,
    );
  }
  for (const tool of DEFAULT_READ_TOOLS) {
    check(`${locale} tool ${tool.name} keeps raw identifier`, presentTool(tool, text).name === tool.name);
  }
  for (const tool of DISABLED_CHANGE_TOOLS) {
    check(`${locale} change tool ${tool.name} keeps raw identifier`, presentChangeTool(tool, text).name === tool.name);
  }
  for (const prompt of EXAMPLE_PROMPTS) {
    const presented = presentPrompt(prompt, text);
    check(
      `${locale} prompt ${prompt.id} keeps id and read-only tool constraints`,
      presented.id === prompt.id &&
        !/update_device|set_cve_patched|check_device_cves|THREATSCOPE_ALLOW_CHANGES/.test(presented.text) &&
        !/THREATSCOPE_ALLOW_CHANGES=true/.test(presented.text),
    );
  }
}

// Required safety, privacy, billing and token preservation in all locales.
const allLocalized = JSON.stringify(AI_UI_DICTIONARIES);
check('no local copy ever shows the write-enabling value', !allLocalized.includes('THREATSCOPE_ALLOW_CHANGES=true'));
for (const locale of ['en', 'ru', 'kk'] as const) {
  const text = textFor(locale);
  const safety = presentSafety(text);
  const safetyJoined = Object.values(safety).join(' ');
  const prereq = presentPrerequisites(text).join(' ');
  check(
    `${locale} safety keeps browser/network boundary`,
    safetyJoined.includes('MCP') &&
      safetyJoined.includes('CVE') &&
      {
        en: /no network requests/.test(safety.browserBoundary) && /no live tools/.test(safety.browserBoundary),
        ru: /сетевых запросов/.test(safety.browserBoundary) && /живые инструменты/.test(safety.browserBoundary),
        kk: /желілік сұрау/.test(safety.browserBoundary) && /тікелей құралдар/.test(safety.browserBoundary),
      }[locale],
  );
  check(
    `${locale} safety keeps loopback pin and non-enforcement warning`,
    safetyJoined.includes('THREATSCOPE_API_URL') &&
      safetyJoined.includes('http://127.0.0.1:8000') &&
      safetyJoined.includes('loopback') &&
      {
        en: /does not enforce loopback/.test(safety.loopback),
        ru: /не требует loopback/.test(safety.loopback),
        kk: /loopback талап етпейді/.test(safety.loopback),
      }[locale],
  );
  check(
    `${locale} safety keeps privacy and permission caution`,
    {
      en: /leave your local network/.test(safety.privacy) && /get permission/.test(safety.privacy),
      ru: /покинуть вашу локальную сеть/.test(safety.privacy) && /разрешение/.test(safety.privacy),
      kk: /желіңізден шығуы мүмкін/.test(safety.privacy) && /рұқсат/.test(safety.privacy),
    }[locale],
  );
  check(
    `${locale} safety keeps assess_event forwarding/billing caution`,
    safetyJoined.includes('assess_event') &&
      {
        en: /cost money/.test(safety.assess) && /optional backend AI analysis/.test(safety.assess),
        ru: /стоить денег/.test(safety.assess) && /ИИ-анализе бэкенда/.test(safety.assess),
        kk: /ақша тұра/.test(safety.assess) && /AI талдауы/.test(safety.assess),
      }[locale],
  );
  check(
    `${locale} safety keeps replay and write-tool limits`,
    safetyJoined.includes('make simulate') &&
      safetyJoined.includes('assess_event') &&
      safetyJoined.includes('~/.threatscope/agent-changes.jsonl') &&
      safetyJoined.includes('ThreatScope'),
  );
  check(
    `${locale} prerequisites keep required technical tokens`,
    prereq.includes('uv') &&
      prereq.includes('Python 3.11+') &&
      prereq.includes('--python 3.12') &&
      prereq.includes('INGEST_TOKEN') &&
      prereq.includes('DATABASE_URL') &&
      prereq.includes('AI_ANALYSIS=false make backend'),
  );
  check(
    `${locale} skills keep tool identifiers and paths exact`,
    SKILLS.every((skill) => skill.steps.every((step, index) => {
      const localized = presentSkill(skill, text).steps[index];
      const ids = step.match(/\b(?:get_overview|search_events|get_device|investigate_event|assess_event|last_event_ts)\b/g) ?? [];
      return ids.every((id) => localized.includes(id));
    })),
  );
  check(
    `${locale} preview facts keep raw fixture/tool tokens`,
    (() => {
      const facts = presentPreviewFacts(SAMPLE_PREVIEW, text);
      const joined = [...facts.known, ...facts.unknown, ...facts.notForwarded].join(' ');
      return (
        joined.includes('demoScenario.json') &&
        joined.includes('demo-0009') &&
        joined.includes('demo-*') &&
        joined.includes('investigate_event') &&
        joined.includes('assess_event') &&
        joined.includes('raw_source') &&
        joined.includes('frontend/src/ui/demoScenario.json')
      );
    })(),
  );
  check(
    `${locale} prompt safe constraints name real tools`,
    presentPrompt(EXAMPLE_PROMPTS[0], text).text.includes('get_overview') &&
      presentPrompt(EXAMPLE_PROMPTS[0], text).text.includes('search_events') &&
      presentPrompt(EXAMPLE_PROMPTS[0], text).text.includes('get_device') &&
      presentPrompt(EXAMPLE_PROMPTS[0], text).text.includes('assess_event') &&
      presentPrompt(EXAMPLE_PROMPTS[1], text).text.includes('get_device') &&
      presentPrompt(EXAMPLE_PROMPTS[2], text).text.includes('investigate_event') &&
      presentPrompt(EXAMPLE_PROMPTS[3], text).text.includes('UTC'),
  );
}

// Runtime selection uses the foundation locale and leaves interpolation/fallback safe.
setLocale('ru');
check('aiT follows active RU locale from getLocale', getLocale() === 'ru' && aiT('tabs.skills') === AI_UI_RU['tabs.skills']);
setLocale('kk');
check('aiT follows active KK locale from getLocale', getLocale() === 'kk' && aiT('tabs.skills') === AI_UI_KK['tabs.skills']);
setLocale('en');
check('aiT follows active EN locale', aiT('tabs.skills') === 'Skills');
equal(
  'number placeholders use Intl formatting per locale',
  translateAiUi('en', 'preview.known.events', { total: 1234, source: 'demoScenario.json' }),
  `${new Intl.NumberFormat('en').format(1234)} synthetic events in the local fixture demoScenario.json.`,
);
check(
  'missing placeholder stays visible',
  translateAiUi('en', 'prompts.copyLabel', {}) === 'prompt: {title}',
);
check(
  'unknown key falls back to the key string',
  translateAiUi('ru', 'no.such.key' as AiUiKey) === 'no.such.key',
);

// Source guard: no network, storage or process egress in the AI workspace modules.
type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const sources: Array<[string, string]> = [
  ['src/ui/aiWorkspace.ts', fs.readFileSync(`${cwd}/src/ui/aiWorkspace.ts`, 'utf8')],
  ['src/ui/aiWorkspaceData.ts', fs.readFileSync(`${cwd}/src/ui/aiWorkspaceData.ts`, 'utf8')],
  ['src/ui/aiUiMessages.ts', fs.readFileSync(`${cwd}/src/ui/aiUiMessages.ts`, 'utf8')],
];
for (const [name, source] of sources) {
  check(
    `${name}: no network/storage/egress APIs`,
    !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|child_process|\bprocess\.env/.test(source),
  );
  check(`${name}: no innerHTML sink`, !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(source));
}
check(
  'only loopback URL appears anywhere in localized guide copy',
  (allLocalized.match(/https?:\/\/[^"\\\s]+/g) ?? []).every((url) => url === 'http://127.0.0.1:8000'),
);

if (failures > 0) throw new Error(`${failures} AI message check(s) failed`);
console.log('aiUiMessages: ok');
export {};
