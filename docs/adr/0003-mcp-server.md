# ADR 0003 — A separate local MCP server for AI tools

- **Status:** proposed
- **Date:** 2026-12-23

## Context

Administrators increasingly work through AI tools such as Claude Code, Codex and Cursor. These
tools use the Model Context Protocol (MCP) to call other software, and skills to learn how to use
it well. ThreatScope should be usable from them, including for recording fixes.

Two facts limit the choice. The official MCP SDK needs Python 3.11+, while the backend supports
3.9+. The endpoints that edit devices and CVE status have no login.

## Decision

Add `mcp-server/`: a separate Python 3.11+ package that the AI tool starts on the user's machine.
It calls the existing REST API and ships four skills. The backend and the contract do not change.

- Reading is always available. Changes are off unless `THREATSCOPE_ALLOW_CHANGES=true`.
- With changes on, only a ThreatScope on the same machine is accepted.
- Log text is returned under `untrusted`, because attackers can write it.
- A CVE can be marked as patched only if ThreatScope lists it for that device. Every change is
  logged locally, and nothing changes if the log cannot be written.

New dependencies, in this package only: `mcp` and `httpx`.

## Rejected

- **MCP inside the backend.** One shared URL, but it forces a Python upgrade on the whole team and
  needs a login first.
- **Skills that call the API with `curl`.** Quicker to write, but there is no typed interface and
  no place to enforce the change rules.

## Consequences

- One more package and CI job to maintain. It can be removed without touching the rest.
- What the AI reads goes to the model the user chose. With a hosted model that includes device
  names, addresses and log text.
- The server cannot stop a user from auto-approving changes. An AI that is tricked by log text
  could then still mark a listed CVE as patched. The change log makes that visible.
- The API has no lookup by event id, so the server searches the latest 5,000 events.

## Revisit if

- The write endpoints get a login: changes could then work with a remote ThreatScope.
- Several people need one shared server.
- The backend moves to Python 3.11+.
