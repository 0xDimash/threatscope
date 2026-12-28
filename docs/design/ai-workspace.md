# AI integrations workspace

The `#/ai` route is a local setup guide, not an embedded assistant, MCP connection or new network service.
It presents the existing Python 3.11+ local stdio package in `mcp-server/` and its four shipped Agent Skills.
The shell mounts `mountAiWorkspace(host)` and calls the returned cleanup function on exit.

## Interaction and design

- Compact system-font prose and monochrome controls align with the product's restrained UI. Technical
  names, paths and commands retain the existing monospace language.
- Skills are expandable native disclosure sections. MCP presents local prerequisites, safe client
  snippets and actual tool limitations. Example shows data-derived synthetic counts, source and selected IDs.
- Tabs support arrow keys and Home/End, and copy uses the clipboard when available or selects a read-only
  textarea for manual copy. Nothing is executed by the browser.

## Safety and data provenance

- All setup snippets guide a loopback API with writes explicitly disabled. The existing package can
  be configured to read an alternate API outside this page; the browser does not provide that option,
  validate connections, or enable write tools.
- The copyable backend command `AI_ANALYSIS=false make backend` assumes a prepared local environment
  with an existing private local `INGEST_TOKEN` auth configuration (startup requires it by default)
  and a separate local synthetic/demo-only database configured via `DATABASE_URL`, never production
  or real records. The guide shows no token value, no token-generation step and no auth bypass; it
  disables optional backend AI analysis for this setup and is not a live connection.
- The five read tools are real server capabilities. `assess_event` can forward event data to a hosted
  model only if optional backend AI analysis is enabled. The setup uses local rules and the sample
  prompts avoid that tool.
- The existing record-fix skill and disabled mutation tools are documented, not activated. Changes
  to ThreatScope records do not alter real devices.
- The sample is computed deterministically from `frontend/src/ui/demoScenario.json` (39 synthetic
  records, 17 high and 12 critical). It is not AI output, stored live history or a calculated attack path.
  It does not show raw log text, addresses or payloads. Recorded replay IDs are not available from MCP.
- An external model may receive device names, addresses, vulnerabilities and attacker-controlled
  text. Use demo data to demonstrate the integration and obtain permission before reading a real network.

## Setup references

- Repository: `mcp-server/README.md`, `mcp-server/threatscope_mcp/config.py`,
  `mcp-server/threatscope_mcp/read_tools.py`, and `mcp-server/skills/*/SKILL.md`.
- OpenCode v2 local stdio syntax and `--env` flags: [MCP servers](https://opencode.ai/docs/mcp-servers/)
  (also checked against installed OpenCode 2.4.1 help).
- OpenCode skills directory compatibility: [Agent Skills](https://opencode.ai/docs/skills/).
- The local backend requires a prepared Python environment; Python 3.12 was used for the integration smoke test.

## QA

- `cd frontend && npm run typecheck && npm test && npm run build` includes the pure workspace data tests.
- Browser component QA uses the isolated mount/unmount interface, a static bundle and local loopback
  page only: 1440×900, 900×768, 390×844, 320×568, 568×320. Verify all three tabs, keyboard tab
  navigation, expanded skills, exact copy text / fallback selection, teardown and remount, no
  page overflow, and no external requests.
- Existing MCP suite: 84 mocked/local checks plus one real-backend smoke test on disposable SQLite,
  synthetic records, loopback, and `AI_ANALYSIS=false`. No production API or real data was used.
