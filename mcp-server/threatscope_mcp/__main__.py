from __future__ import annotations

import os
import sys

from threatscope_mcp.api import ThreatScopeApi
from threatscope_mcp.config import ConfigError, load_settings
from threatscope_mcp.server import build_server


def main() -> None:
    try:
        settings = load_settings(os.environ)
    except ConfigError as exc:
        print(f"threatscope-mcp: {exc}", file=sys.stderr)
        sys.exit(2)
    build_server(settings, ThreatScopeApi(settings)).run("stdio")


if __name__ == "__main__":
    main()
