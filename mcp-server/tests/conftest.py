"""A fake ThreatScope API, and helpers that call tools the way an AI tool does."""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
import pytest
from mcp import Client
from mcp.types import CallToolResult

from threatscope_mcp.api import ThreatScopeApi
from threatscope_mcp.config import Settings
from threatscope_mcp.server import build_server

API_URL = "http://127.0.0.1:8000"


def ok(body: Any, status: int = 200) -> Callable[[httpx.Request], httpx.Response]:
    return lambda _request: httpx.Response(status, json=body)


class FakeApi:
    def __init__(self, tmp_path: Path) -> None:
        self.routes: dict[tuple[str, str], Callable[[httpx.Request], httpx.Response]] = {}
        self.requests: list[httpx.Request] = []
        self.change_log = tmp_path / "log" / "changes.jsonl"

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        route = self.routes.get((request.method, request.url.path))
        return route(request) if route else httpx.Response(404, json={"detail": "no such route"})

    def sent(self, method: str) -> list[httpx.Request]:
        return [request for request in self.requests if request.method == method]

    def log(self) -> list[dict[str, Any]]:
        if not self.change_log.is_file():
            return []
        return [json.loads(line) for line in self.change_log.read_text("utf-8").splitlines()]

    def client(self, **overrides: Any) -> Client:
        values = {"api_url": API_URL, "allow_changes": False, "change_log": self.change_log}
        settings = Settings(**{**values, **overrides})
        api = ThreatScopeApi(settings, transport=httpx.MockTransport(self.handle))
        return Client(build_server(settings, api), raise_exceptions=True)


@pytest.fixture()
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture()
def fake(tmp_path: Path) -> FakeApi:
    return FakeApi(tmp_path)


async def call(
    fake: FakeApi, tool: str, args: dict[str, Any] | None = None, **settings: Any
) -> CallToolResult:
    async with fake.client(**settings) as client:
        return await client.call_tool(tool, args or {})


def text(result: CallToolResult) -> str:
    return result.content[0].text


def data(result: CallToolResult) -> dict[str, Any]:
    assert not result.is_error, text(result)
    return json.loads(text(result))
