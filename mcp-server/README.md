# ThreatScope for AI tools

Lets Claude Code, Codex, Cursor and other AI tools read ThreatScope, and optionally record fixes
in it. There are two parts: an **MCP server** (the tools) and **skills** (how to use them well).

> **Privacy:** what the AI reads goes to the model you use. With a hosted model, device names,
> addresses, CVEs and log text leave your network. Use demo data for demos, and get permission
> before connecting a real network.

## Install

You need [uv](https://docs.astral.sh/uv/) and a running ThreatScope backend (`make backend`).
uv finds or downloads Python 3.11+ and installs the packages on first start.

Replace `/path/to/threatscope` below with the full path to this repository.

**Claude Code**

```bash
claude mcp add --scope user threatscope -- uv run --directory /path/to/threatscope/mcp-server threatscope-mcp
```

**Codex**

```bash
codex mcp add threatscope -- uv run --directory /path/to/threatscope/mcp-server threatscope-mcp
```

**Cursor and others:** add this to `~/.cursor/mcp.json`, or to your tool's MCP settings.

```json
{
  "mcpServers": {
    "threatscope": {
      "command": "uv",
      "args": ["run", "--directory", "/path/to/threatscope/mcp-server", "threatscope-mcp"]
    }
  }
}
```

If the tool cannot find `uv`, use its full path (`which uv`).

### Skills

Copy the folders in `skills/` to where your tool looks for them, then restart it:

| Tool | Folder |
|---|---|
| Claude Code | `~/.claude/skills/` |
| Codex, Cursor | `~/.agents/skills/` |

```bash
mkdir -p ~/.claude/skills && cp -R /path/to/threatscope/mcp-server/skills/threatscope-* ~/.claude/skills/
```

For other tools, see their documentation on Agent Skills. The server also works without skills.

## Try it

- "What needs attention in ThreatScope?"
- "What happened on the Egov Portal today, and what could it have reached?"
- "Write this up for my colleagues."
- "I updated the Egov Portal to 1.25.3." (needs changes turned on)

Events from the recorded demo replay are not stored, so the AI cannot look them up. Use the live
feed or `make simulate`.

## Tools

| Tool | What it does |
|---|---|
| `get_overview` | Threat level, counts, kill chain |
| `search_events` | Events by severity, type, target and time |
| `get_device` | One device with risk and CVEs, or all devices |
| `investigate_event` | Likely path, reachable devices, CVE status |
| `assess_event` | Danger and first actions. If the backend has `AI_ANALYSIS=true`, this sends the event to Claude and may cost money |
| `update_device`* | Corrects vendor, model or firmware |
| `set_cve_patched`* | Marks a CVE as patched, or takes that back |
| `check_device_cves`* | Looks up CVEs again. Sends the product name and version to NVD |

\* Only with changes turned on.

## Turning changes on

Add `THREATSCOPE_ALLOW_CHANGES=true` to the server's environment:

```bash
claude mcp add --scope user threatscope --env THREATSCOPE_ALLOW_CHANGES=true -- uv run --directory /path/to/threatscope/mcp-server threatscope-mcp
```

If it is already added, run `claude mcp remove --scope user threatscope` first.

**Do not auto-approve the three change tools.** Attackers can write text into logs, and that text
can try to persuade an AI to hide a weakness. The server only accepts CVEs that ThreatScope lists
for the device and logs every change, but your approval is the real check.

- Changes work only with ThreatScope on this computer, because its write endpoints have no login.
- Every change is written to `~/.threatscope/agent-changes.jsonl` before it is sent, then again
  with its result: `ok`, `failed` or `unknown`. If the first line cannot be written, nothing is
  changed. Refused CVE marks are logged too.
- Patch marks stay when a device's product or version changes. Check them after a replacement.
- `make seed` resets device details and patch marks.

## Settings

| Variable | Default |
|---|---|
| `THREATSCOPE_API_URL` | `http://127.0.0.1:8000` |
| `THREATSCOPE_ALLOW_CHANGES` | off; only `true` turns it on |
| `THREATSCOPE_CHANGE_LOG` | `~/.threatscope/agent-changes.jsonl` |

## Development

```bash
uv venv -p 3.12 .venv && uv pip install -p .venv -e ".[dev]"
.venv/bin/ruff check . && .venv/bin/pytest -q
```

`tests/test_e2e.py` starts the real backend on a temporary database. It uses
`backend/.venv/bin/python`, or the Python in `THREATSCOPE_BACKEND_PYTHON`, and is skipped if
neither exists.
