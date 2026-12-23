from __future__ import annotations

import httpx
import pytest
from conftest import call, ok, text

pytestmark = pytest.mark.anyio


def failing(error: type[httpx.TransportError]):
    def route(request: httpx.Request) -> httpx.Response:
        raise error("internal detail", request=request)

    return route


async def failure(fake, route) -> str:
    fake.routes["GET", "/api/state"] = route
    result = await call(fake, "get_overview")
    assert result.is_error
    return text(result)


async def test_backend_not_running(fake):
    message = await failure(fake, failing(httpx.ConnectError))
    assert "not running at http://127.0.0.1:8000" in message
    assert "make backend" in message


async def test_backend_too_slow(fake):
    assert "did not answer in time" in await failure(fake, failing(httpx.ReadTimeout))


async def test_server_error_hides_details(fake):
    message = await failure(fake, lambda _r: httpx.Response(500, text="Traceback: secret"))
    assert "error 500" in message
    assert "Traceback" not in message


async def test_client_error_shows_the_reason(fake):
    assert "bad cursor" in await failure(fake, ok({"detail": "bad cursor"}, 400))


async def test_validation_error_is_readable(fake):
    body = {"detail": [{"loc": ["body", "firmware"], "msg": "too long", "input": "x"}]}
    assert "firmware: too long" in await failure(fake, ok(body, 422))


async def test_redirects_are_not_followed(fake):
    redirect = httpx.Response(307, headers={"location": "http://evil.example/api/state"})
    assert "307" in await failure(fake, lambda _r: redirect)
    assert len(fake.requests) == 1


async def test_answer_that_is_not_json(fake):
    message = await failure(fake, lambda _r: httpx.Response(200, text="<html>"))
    assert "is not ThreatScope" in message
