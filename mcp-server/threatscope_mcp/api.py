"""Calls to the ThreatScope REST API, with errors an agent can act on."""

from __future__ import annotations

from typing import Any

import httpx
from mcp.server.mcpserver.exceptions import ToolError

from threatscope_mcp.config import Settings


class ApiError(ToolError):
    """The message reaches the agent; the SDK hides every other kind of exception."""


class ApiDown(ApiError):
    pass


class ApiTimeout(ApiError):
    pass


class ApiStatus(ApiError):
    def __init__(self, status: int, detail: str) -> None:
        super().__init__(f"ThreatScope answered with error {status}{detail and ': ' + detail}")
        self.status = status
        self.detail = detail


class ThreatScopeApi:
    def __init__(
        self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None
    ) -> None:
        self._url = settings.api_url
        self._transport = transport

    async def get(
        self, path: str, params: dict[str, Any] | None = None, timeout: float = 10.0
    ) -> Any:
        return await self._request("GET", path, timeout, params=params)

    async def send(self, method: str, path: str, json: Any = None, timeout: float = 10.0) -> Any:
        return await self._request(method, path, timeout, json=json)

    async def _request(self, method: str, path: str, timeout: float, **kwargs: Any) -> Any:
        # trust_env=False: a proxy setting must not carry local traffic off this machine.
        client = httpx.AsyncClient(
            base_url=self._url, transport=self._transport, timeout=timeout, trust_env=False
        )
        try:
            async with client:
                response = await client.request(method, path, **kwargs)
        except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
            raise ApiDown(
                f"ThreatScope is not running at {self._url}. Start it with `make backend`."
            ) from exc
        except httpx.TransportError as exc:
            # Sent, but no full answer: whether the backend acted on it is unknown.
            raise ApiTimeout("ThreatScope did not answer in time.") from exc
        if not response.is_success:
            raise ApiStatus(response.status_code, _detail(response))
        try:
            return response.json()
        except ValueError as exc:
            raise ApiError(f"The server at {self._url} is not ThreatScope.") from exc


def _detail(response: httpx.Response) -> str:
    """The backend's own reason. 502 carries NVD's; other server errors stay private."""
    if response.status_code >= 500 and response.status_code != 502:
        return ""
    try:
        detail = response.json()["detail"]
    except (ValueError, KeyError, TypeError):
        return ""
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list):  # FastAPI validation errors
        return "; ".join(f"{item['loc'][-1]}: {item['msg']}" for item in detail)
    return ""
